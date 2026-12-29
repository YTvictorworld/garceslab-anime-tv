import { getClientIdentity } from "@/api/client/client-identity"
import { buildSeaQuery } from "@/api/client/requests"
import { appendServerHMACToken, getServerAuthHeaders } from "@/api/client/server-auth"
import { getServerBaseUrl } from "@/api/client/server-url"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { useGetContinuityWatchHistory } from "@/api/hooks/continuity.hooks"
import type { MediaInfo, Mediastream_MediaContainer, Models_MediastreamSettings } from "@/api/generated/types"
import { useServerUrl } from "@/atoms/server.atoms"
import { logger } from "@/lib/utils/logger"
import { toast } from "@/lib/utils/toast"
import { describeDevice, getDeviceInfo } from "@/lib/webos/device-info"
import {
    browserCodecProbe,
    decidePlayback,
    describeAudio,
    describeVideo,
    pixelBitDepth,
    videoCodecName,
} from "@/lib/webos/playback-capabilities"
import { tvBrand } from "@/lib/webos/tizen-platform"
import { describeTVAudioTrack } from "@/lib/webos/tv-audio"
import type { MpvChapter, MpvExternalSubtitle, MpvMediaEvent, MpvSourceAudioTrack } from "@/platform/player"
import React from "react"
import { createDirectStreamSession, describeStreamCodecs, type DirectStreamSession, directStreamChapters } from "./direct-stream"
import { afterConvertedStreamFailed, convertedStreamRequest, nativeHlsFailureWantsHlsJs, fileAudioTracksFor, type OcrTrackSet, useDirectPlayPorts, withOcrTracks } from "@/features/direct-play"
import { requestForcedConversion, serverConvertsForTV, useConversionSession, useOcrTracks } from "./server-conversion"
import { type TranslatedTrackSlot, useTranslatedTrack, withTranslatedTrack } from "@/features/subtitle-translation"
import { streamAudioWarning, streamFailureMessage } from "./direct-stream-format"
import { endKeptStream, keptDirectStreams } from "./kept-direct-stream"
import { proxiedUrl } from "../../features/player/contracts/index.ts"
import { getWatchHistoryResumePosition, WEB_TV_RESUME_RULE } from "../../features/player/contracts/index.ts"
import { useEpisodePositions } from "../../features/player/contracts/hooks"
import { directPlayStartSec } from "./direct-play-first-subtitles"
import type { MobilePlaybackSource, WebPlaybackPlan } from "./types"

const log = logger("web-playback-plan")

const SUBS_ENDPOINT = "/api/v1/mediastream/subs"
/** Fonts attached to a library file, and to a stream played through the server's pipeline. */
const LIBRARY_FONTS_ENDPOINT = "/api/v1/mediastream/att/"
const STREAM_FONTS_ENDPOINT = "/api/v1/directstream/att/"
// The request runs ffprobe/ffmpeg on the server; don't hold playback back for long.
const TIMEOUT_MS = 8000
/** MediaError codes for "can't decode" and "format not supported". */
const DECODE_ERRORS = new Set([3, 4])
/** MEDIA_ERR_NETWORK: the web player also reports HTTP failures of the source with it. */
const NETWORK_ERROR = 2
/** Taller than this is beyond a Full HD TV's decoder (1088: coded height of 1080p). */
const FULL_HD_HEIGHT = 1088
const NO_SUBTITLES: MpvExternalSubtitle[] = []

/** What the plan was built from, kept for explaining a later error. */
type Resolved = {
    key: string
    plan: Omit<WebPlaybackPlan, "onPlaybackError">
    library: boolean
    transcodeAvailable: boolean
    audioWarnings: string[]
    mediaInfo?: MediaInfo
}

function serverUrlOf(source: MobilePlaybackSource) {
    const apiIndex = source.url.indexOf("/api/v1/")
    return apiIndex < 0 ? null : source.url.slice(0, apiIndex)
}

function isLibraryFile(source: MobilePlaybackSource | null): source is MobilePlaybackSource {
    return !!source?.localFile?.path && source.streamKind === "http" && serverUrlOf(source) !== null
}

function toChapters(mediaInfo: MediaInfo | undefined): MpvChapter[] {
    return (mediaInfo?.chapters ?? [])
        .filter(chapter => Number.isFinite(chapter.startTime))
        .map((chapter, index) => ({ id: index, time: chapter.startTime, title: chapter.name || undefined }))
}

function toSubtitles(serverUrl: string, mediaInfo: MediaInfo | undefined): MpvExternalSubtitle[] {
    return (mediaInfo?.subtitles ?? []).flatMap((subtitle) => {
        if (!subtitle.link) return []
        const endpoint = `${SUBS_ENDPOINT}${subtitle.link}`
        return [{
            url: appendServerHMACToken(`${serverUrl}${endpoint}`, endpoint),
            title: subtitle.title,
            lang: subtitle.language,
        }]
    })
}

/** A library file's audio tracks in file order, and how the TV takes each. */
function toAudioTracks(mediaInfo: MediaInfo | undefined): MpvSourceAudioTrack[] {
    return (mediaInfo?.audios ?? []).map(audio => describeTVAudioTrack({
        codec: audio.codec,
        channels: audio.channels || undefined,
        language: audio.language,
        title: audio.title,
        default: audio.isDefault,
    }))
}

/** Says why the player left an audio track (the web player switches on its own). */
function announceAudioFallback(from: MpvSourceAudioTrack, to: MpvSourceAudioTrack) {
    const name = to.title || to.language
    log.info("Left an audio track the TV plays silently", { from: from.codec, to: to.codec, language: to.language })
    toast.info(`Playing the ${name ? `${name} ` : "other "}audio track (${to.codec}): ${tvBrand()} TVs play ${from.codec} with no or partial sound.`, {
        visibilityTime: 6000,
    })
}

/** Font URLs for libass, each signed for its own path (the server checks the token against it). */
function toFonts(serverUrl: string, endpoint: string, names: readonly string[] | undefined): string[] {
    return (names ?? []).map((name) => {
        const path = `${endpoint}${name}`
        return appendServerHMACToken(`${serverUrl}${endpoint}${encodeURIComponent(name)}`, path)
    })
}

function streamFonts(source: MobilePlaybackSource | null): string[] | undefined {
    const serverUrl = source?.directStreamPlaybackId ? serverUrlOf(source) : null
    if (!serverUrl) return undefined
    const names = source?.mkvMetadata?.attachments?.filter(attachment => attachment.type === "font").map(attachment => attachment.filename)
    return toFonts(serverUrl, STREAM_FONTS_ENDPOINT, names)
}

function requestStream(serverUrl: string, path: string, streamType: "direct" | "transcode") {
    return buildSeaQuery<Mediastream_MediaContainer>({
        serverUrl,
        endpoint: API_ENDPOINTS.MEDIASTREAM.RequestMediastreamMediaContainer.endpoint,
        method: "POST",
        data: { path, streamType, clientId: getClientIdentity().clientId },
        muteError: true,
        timeoutMs: TIMEOUT_MS,
    })
}

function shutdownTranscode(serverUrl: string) {
    void buildSeaQuery<boolean>({
        serverUrl,
        endpoint: API_ENDPOINTS.MEDIASTREAM.MediastreamShutdownTranscodeStream.endpoint,
        method: "POST",
        muteError: true,
    }).catch(error => log.warning("Could not stop the server's transcode", error))
}

/**
 * Asks the server about a library file: its tracks, chapters and codecs.
 * When the TV can't decode it (or did not, `forceTranscode`) and the server
 * transcodes, the plan plays the server's HLS transcode instead.
 */
async function resolveLibraryPlan(source: MobilePlaybackSource, forceTranscode: boolean, startPosition?: number): Promise<Omit<Resolved, "key">> {
    const serverUrl = serverUrlOf(source)!
    const path = source.localFile!.path

    const [container, settings, device] = await Promise.all([
        requestStream(serverUrl, path, "direct").catch((error) => {
            log.warning("Could not get the file's media info from the server", error)
            return undefined
        }),
        buildSeaQuery<Models_MediastreamSettings>({
            serverUrl,
            endpoint: API_ENDPOINTS.MEDIASTREAM.GetMediastreamSettings.endpoint,
            method: "GET",
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }).catch(() => undefined),
        getDeviceInfo(),
    ])

    const mediaInfo = container?.mediaInfo
    const decision = decidePlayback(mediaInfo, browserCodecProbe(), device)
    const transcodeAvailable = !!settings?.transcodeEnabled && !settings.directPlayOnly
    const reasons = decision.reasons
    const video = mediaInfo?.video

    const plan: Omit<WebPlaybackPlan, "onPlaybackError"> = {
        externalSubtitles: toSubtitles(serverUrl, mediaInfo),
        subtitleFonts: toFonts(serverUrl, LIBRARY_FONTS_ENDPOINT, mediaInfo?.fonts),
        chapters: toChapters(mediaInfo),
        startPosition,
        mediaInfoSummary: {
            mode: "direct",
            reasons,
            videoCodec: describeVideo(video),
            audioCodec: describeAudio(mediaInfo?.audios),
            resolution: video?.width && video.height ? `${video.width}×${video.height}` : undefined,
            device: describeDevice(device) ?? undefined,
        },
    }
    if (device.uhd === false) plan.maxVideoHeight = FULL_HD_HEIGHT

    if ((decision.mode === "transcode" || forceTranscode) && transcodeAvailable) {
        const transcode = await requestStream(serverUrl, path, "transcode").catch((error) => {
            log.warning("The server could not start transcoding", error)
            return undefined
        })
        if (transcode?.streamUrl) {
            plan.url = `${serverUrl}${transcode.streamUrl}`
            plan.headers = getServerAuthHeaders()
            plan.preferMse = true
            plan.isHls = true
            const summary = plan.mediaInfoSummary!
            summary.mode = "transcode"
            // The server's transcode is always H.264.
            summary.videoCodec = `${summary.videoCodec ?? "source"} → H.264`
            if (forceTranscode && reasons.length === 0) summary.reasons = ["the TV could not decode the original file"]
        }
    }
    if (plan.mediaInfoSummary!.mode === "direct") {
        // Direct play: the TV's player starts on the file's default track, which may be one it plays silently.
        plan.audioTracks = toAudioTracks(mediaInfo)
        plan.onAudioTrackFallback = announceAudioFallback
    }

    log.info("Playback plan", {
        sourceId: source.id,
        mode: plan.mediaInfoSummary!.mode,
        reasons,
        audioWarnings: decision.audioWarnings,
        transcodeAvailable,
        video: describeVideo(video),
    })

    return { plan, library: true, transcodeAvailable, audioWarnings: decision.audioWarnings, mediaInfo }
}

function describeFileCodec(mediaInfo: MediaInfo | undefined) {
    const video = mediaInfo?.video
    if (!video?.codec) return undefined
    const depth = pixelBitDepth(video.pixFmt)
    return `${depth > 8 ? `${depth}-bit ` : ""}${videoCodecName(video.codec)}`
}

/** The text for a decode error that the plan can't work around. */
function decodeErrorMessage(source: MobilePlaybackSource, resolved: Resolved | null) {
    const base = "The TV could not decode this video"
    // A torrent or debrid stream: name what LG's decoders don't take and what to do instead.
    if (source.directStreamPlaybackId) return streamFailureMessage(describeStreamCodecs(source.mkvMetadata), { serverConverts: serverConvertsForTV() })
    if (!resolved?.library) {
        return `${base}. Only files in your library can be transcoded by the server; streams play as they are.`
    }
    const summary = resolved.plan.mediaInfoSummary
    if (summary?.mode === "transcode") return `${base}, even after the server transcoded it to H.264.`
    const what = summary?.reasons?.length ? summary.reasons.join(", ") : describeFileCodec(resolved.mediaInfo)
    const detail = what ? ` (${what})` : ""
    if (!resolved.transcodeAvailable) {
        return `${base}${detail}. Turn on transcoding in the server's media streaming settings to play it on this TV.`
    }
    log.warning("Decode error after the transcode fallback", source.id)
    return `${base}${detail}.`
}

function announce(plan: Omit<WebPlaybackPlan, "onPlaybackError">, audioWarnings: string[], fallback: boolean) {
    const summary = plan.mediaInfoSummary
    const reasons = summary?.reasons ?? []
    const audio = audioWarnings.length > 0 ? ` ${audioWarnings.join(". ")}.` : ""
    if (summary?.mode === "transcode") {
        const why = fallback ? "the TV could not decode the original file" : `this TV can't play ${reasons.join(", ")}`
        // The transcode carries AAC audio, so audio warnings no longer apply.
        toast.info(`Transcoding: ${why}.`, { visibilityTime: 4000 })
    } else if (reasons.length > 0) {
        toast.warning(`This TV may not play ${reasons.join(", ")}. Turn on transcoding on the server if it fails.${audio}`, { visibilityTime: 5000 })
    } else if (audio) {
        toast.warning(audio.trim(), { visibilityTime: 4000 })
    }
}

/**
 * One direct-stream session per source. Leaving the player doesn't end it:
 * the stream keeps running on the server and the session keeps collecting
 * subtitle lines, so playing the episode again picks it up where it was
 * (kept-direct-stream.ts). A finished episode has nothing to come back to.
 */
function useDirectStreamSession(source: MobilePlaybackSource | null) {
    const [current, setCurrent] = React.useState<{ id: string; session: DirectStreamSession } | null>(null)
    const latest = React.useRef(source)
    latest.current = source
    const id = source?.directStreamPlaybackId ? source.id : null
    const otherPlaybackId = source && !source.directStreamPlaybackId ? source.id : null

    // A library file or an online stream ends a kept stream, as another stream would.
    React.useEffect(() => {
        if (otherPlaybackId) endKeptStream("terminate")
    }, [otherPlaybackId])

    React.useEffect(() => {
        const source = latest.current
        const playbackId = source?.directStreamPlaybackId
        if (!id || !source || !playbackId) {
            setCurrent(null)
            return
        }
        const kept = keptDirectStreams.current()
        let session: DirectStreamSession
        if (kept?.playbackId === playbackId) {
            session = kept.session
            session.reattach()
        } else {
            const created = createDirectStreamSession(source)
            if (!created) return
            session = created
            const audioWarning = streamAudioWarning(describeStreamCodecs(source.mkvMetadata))
            if (audioWarning) {
                toast.warning(audioWarning, { visibilityTime: 6000 })
            }
        }
        keptDirectStreams.attach({ playbackId, mediaId: source.mediaId, episodeNumber: source.episodeNumber, source, session })
        setCurrent({ id, session })
        return () => {
            // A converted stream's session ends when the player leaves (#100): nothing to come back to.
            if (session.ended() || source.streamKind === "hls") endKeptStream("terminate", playbackId)
            else if (keptDirectStreams.leave(playbackId, session.position())) session.release()
        }
    }, [id])

    return current
}

/**
 * Garceslab Anime: a direct-play plan with the translated Spanish track after
 * the file's own streamed tracks; seeks and pauses tell the server where the
 * player is, so it translates there first.
 */
function withTranslation<P extends Pick<WebPlaybackPlan, "streamedSubtitles" | "onMediaEvent">>(plan: P, translated: TranslatedTrackSlot | null): P & Pick<WebPlaybackPlan, "translatedSubtitles"> {
    if (!translated) return plan
    const onMediaEvent = plan.onMediaEvent
    return {
        ...plan,
        streamedSubtitles: withTranslatedTrack(plan.streamedSubtitles, translated),
        translatedSubtitles: translated,
        onMediaEvent: (event: MpvMediaEvent) => {
            onMediaEvent?.(event)
            if (event.type === "seeked" || event.type === "pause" || event.type === "play") translated.onPosition(event.currentTime, event.paused)
        },
    }
}

/** Episodes ("mediaId:episode") whose converted stream the TV's own HLS player failed on: hls.js from then on. */
const nativeHlsFailedFor = new Set<string>()

/** The browser plays HLS itself (every webOS TV; not the simulator's Chromium). */
function hasNativeHls(): boolean {
    if (typeof document === "undefined") return false
    try {
        return document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== ""
    } catch {
        return false
    }
}

/** A plan with the OCR tracks after its streamed tracks (#100), added as the server reads them. */
function withOcr<P extends Pick<WebPlaybackPlan, "streamedSubtitles">>(plan: P, ocrTracks: OcrTrackSet | null): P {
    return ocrTracks ? { ...plan, streamedSubtitles: withOcrTracks(plan.streamedSubtitles, ocrTracks) } : plan
}

/**
 * The webOS player plays what the TV decodes, so library files are checked
 * first: the server lists their subtitle tracks (which browsers can't read
 * from MKV), chapters and codecs, and transcodes what the TV can't play.
 * Resolves `undefined` while asking. Other streams play as they are.
 */
export function useWebPlaybackPlan(source: MobilePlaybackSource | null): WebPlaybackPlan | undefined {
    const [resolved, setResolved] = React.useState<Resolved | null>(null)
    // Set when a direct-play file failed to decode: play it transcoded from there.
    const [fallback, setFallback] = React.useState<{ id: string; position?: number } | null>(null)
    const { data: watchHistory } = useGetContinuityWatchHistory()
    const episodePositions = useEpisodePositions(source?.mediaId)
    const directStream = useDirectStreamSession(source)
    // Direct play's session, through its port (filled by src/composition/providers/direct-play-provider.tsx).
    const directPlayPorts = useDirectPlayPorts()
    // Direct-play streams from Continue watching carry no position: the watch history has it.
    const directPlay = directPlayPorts.useDirectPlaySession(source, directPlayStartSec(
        source?.resumePositionSec,
        source?.directPlay ? getWatchHistoryResumePosition(watchHistory, source, WEB_TV_RESUME_RULE, episodePositions) : null,
    ))
    // Garceslab Anime: the server's Spanish translation of the file, as one more subtitle track.
    // Direct play gets the job with the link; a relayed or converted stream from the server's announcement.
    const translated = useTranslatedTrack(
        source?.directPlay ? source.subtitleTranslation : null,
        source && (source.directPlay || source.directStreamPlaybackId) ? { key: source.id, mediaId: source.mediaId, episode: source.episodeNumber } : null,
    )
    // Garceslab Anime (#100): text the server reads from image subtitles, and a converted stream's session.
    const ocrTracks = useOcrTracks(source)
    const conversion = useConversionSession(source)
    const directPlayPlan = React.useMemo(
        () => directPlay ? withOcr(withTranslation(directPlay.plan, translated), ocrTracks) : null,
        [directPlay, ocrTracks, translated],
    )
    const serverUrl = useServerUrl()
    const library = isLibraryFile(source)
    const streamIsHls = source?.streamKind === "hls"
    const subtitleFonts = React.useMemo(() => streamFonts(source), [source])
    const forceTranscode = !!source && fallback?.id === source.id
    const key = source ? `${source.id}:${forceTranscode ? "transcode" : "auto"}` : ""
    // The effect runs per source id: the source object can be replaced during
    // playback, and planning again would restart the server's transcode.
    const latest = React.useRef({ source, fallback, watchHistory, episodePositions })
    latest.current = { source, fallback, watchHistory, episodePositions }

    React.useEffect(() => {
        const { source, fallback, watchHistory, episodePositions } = latest.current
        if (!source || !library) return
        let cancelled = false
        let transcoding = false
        const serverUrl = serverUrlOf(source)!
        // Library files resume from the watch history. Passing the position
        // with the source lets the player start there (mediaOption on webOS)
        // instead of seeking once playback has begun.
        const startPosition = forceTranscode
            ? fallback?.position
            : (source.resumePositionSec ?? getWatchHistoryResumePosition(watchHistory, source, WEB_TV_RESUME_RULE, episodePositions) ?? undefined)

        resolveLibraryPlan(source, forceTranscode, startPosition)
            .catch((error): Omit<Resolved, "key"> => {
                log.warning("Could not plan playback; playing the file directly", error)
                return { plan: { externalSubtitles: NO_SUBTITLES }, library: true, transcodeAvailable: false, audioWarnings: [] }
            })
            .then((result) => {
                transcoding = result.plan.mediaInfoSummary?.mode === "transcode"
                if (cancelled) {
                    if (transcoding) shutdownTranscode(serverUrl)
                    return
                }
                setResolved({ ...result, key })
                announce(result.plan, result.audioWarnings, forceTranscode)
            })

        return () => {
            cancelled = true
            if (transcoding) shutdownTranscode(serverUrl)
        }
    }, [forceTranscode, key, library])

    const current = library ? (resolved?.key === key ? resolved : null) : null

    // A converted stream the TV's own HLS player failed on plays with hls.js instead (once), from
    // where it failed; the episode's next converted stream (a forced conversion) goes straight there.
    const [hlsJsFor, setHlsJsFor] = React.useState<{ id: string; position: number } | null>(null)
    const episodeKey = source ? `${source.mediaId}:${source.episodeNumber}` : ""
    const usesHlsJs = streamIsHls && (!hasNativeHls() || hlsJsFor?.id === source?.id || nativeHlsFailedFor.has(episodeKey))
    React.useEffect(() => {
        if (!source?.directStreamPlaybackId || !streamIsHls) return
        log.info("Converted stream", { player: usesHlsJs ? "hls.js" : "the TV's own HLS player", sourceId: source.id })
    }, [source?.directStreamPlaybackId, source?.id, streamIsHls, usesHlsJs])

    const onPlaybackError = React.useCallback<NonNullable<WebPlaybackPlan["onPlaybackError"]>>((error) => {
        if (!source) return null
        // A converted stream on the TV's own HLS player: hls.js once, whatever the error (#127).
        if (source.directStreamPlaybackId && streamIsHls && nativeHlsFailureWantsHlsJs(error.code, error.position)
            && afterConvertedStreamFailed({ hls: true, nativeHls: !usesHlsJs, serverConverts: true, forcedTried: false }) === "hls.js") {
            log.warning("The TV's own HLS player failed on the converted stream; trying hls.js", { code: error.code, sourceId: source.id, positionSec: Math.round(error.position) })
            nativeHlsFailedFor.add(`${source.mediaId}:${source.episodeNumber}`)
            setHlsJsFor({ id: source.id, position: Math.max(0, error.position) })
            return true
        }
        // A server or network failure, not the format: transcoding wouldn't help.
        if (error.code === NETWORK_ERROR) return error.message
        if (!DECODE_ERRORS.has(error.code ?? 0)) return null
        // A stream the server sent (relayed or converted) that the TV can't decode: a server that
        // converts is asked for a converted stream once per episode (#100), before the error.
        if (source.directStreamPlaybackId && serverConvertsForTV() && requestForcedConversion(source)) {
            log.info("The TV couldn't decode the server's stream; asking it to convert", { sourceId: source.id })
            return true
        }
        if (current && current.library && current.transcodeAvailable
            && current.plan.mediaInfoSummary?.mode !== "transcode" && fallback?.id !== source.id) {
            log.info("Direct play failed to decode; switching to the server's transcode", { sourceId: source.id, position: error.position })
            setFallback({ id: source.id, position: error.position > 0 ? error.position : current.plan.startPosition })
            return true
        }
        return decodeErrorMessage(source, current)
    }, [current, fallback?.id, source, streamIsHls, usesHlsJs])

    return React.useMemo(() => {
        if (!source) return undefined
        if (source.directPlay) {
            // Direct-play test: wait for the file's header (tracks, Cues), then play the link as it is.
            if (!directPlayPlan) return undefined
            return { ...directPlayPlan, onPlaybackError: directPlayPorts.directPlayErrorMessage }
        }
        if (source.directStreamPlaybackId) {
            // Wait for the session, or the server would never hear the player loaded.
            if (directStream?.id !== source.id) return undefined
            const codecs = describeStreamCodecs(source.mkvMetadata)
            // A converted stream: native HLS where the browser has it (a TV), hls.js otherwise.
            const conversionRequest = streamIsHls ? convertedStreamRequest(getServerAuthHeaders(), !usesHlsJs) : null
            // The switch to hls.js loads the same playlist again (a fragment the server never sees).
            const hlsJsRetry = usesHlsJs && hlsJsFor?.id === source.id ? hlsJsFor : null
            const hlsJsUrl = hlsJsRetry ? `${(conversion?.url ?? source.url).replace(/#.*$/, "")}#hls.js` : null
            return {
                externalSubtitles: NO_SUBTITLES,
                mediaInfoSummary: {
                    mode: "direct",
                    reasons: [...codecs.videoProblems, ...codecs.riskyAudio.map(name => `${name} audio`)],
                    videoCodec: codecs.video,
                    audioCodec: codecs.audio.join(", ") || undefined,
                    resolution: codecs.resolution,
                },
                chapters: directStreamChapters(source.mkvMetadata),
                // The file's tracks describe a relayed original only, not a converted stream's renditions.
                audioTracks: fileAudioTracksFor(streamIsHls, codecs.audioTracks),
                onAudioTrackFallback: fileAudioTracksFor(streamIsHls, announceAudioFallback),
                // A stream the server converts (#100) is its HLS playlist. Its token is bound to this
                // TV's client id, sent as headers: through hls.js (convertedStreamRequest). Another
                // audio track asks the server again and loads its new playlist where it was.
                isHls: streamIsHls,
                ...(conversionRequest ? { preferMse: conversionRequest.preferMse, headers: conversionRequest.headers } : {}),
                ...(conversion?.url ? { url: conversion.url, startPosition: conversion.startPosition } : {}),
                ...(hlsJsUrl ? { url: hlsJsUrl, startPosition: hlsJsRetry!.position > 0 ? hlsJsRetry!.position : conversion?.startPosition } : {}),
                serverAudio: conversion?.serverAudio ? { ...conversion.serverAudio, inPlayer: conversionRequest?.audioInPlayer ?? false } : undefined,
                // The server's translation (announced for this stream) and OCR tracks after the file's own.
                ...withOcr(withTranslation({
                    streamedSubtitles: directStream.session.streamedSubtitles,
                    onMediaEvent: directStream.session.onMediaEvent,
                }, translated), ocrTracks),
                subtitleFonts,
                onPlaybackError,
            }
        }
        if (source.continuityKind === "onlinestream" && serverUrl) {
            // Through the server's proxy: the extension's host would refuse the TV directly.
            const server = getServerBaseUrl(serverUrl)
            const proxy = (url: string) => proxiedUrl(server, url, source.headers, appendServerHMACToken)
            return {
                url: proxy(source.url),
                // Sent by the proxy; an empty object keeps the player from using the source's own.
                headers: {},
                isHls: streamIsHls,
                // hls.js: the TV's own HLS player is the one webOS 26 reportedly refuses.
                preferMse: streamIsHls,
                externalSubtitles: NO_SUBTITLES,
                sourceSubtitles: (source.externalSubtitles ?? []).map(subtitle => ({
                    url: proxy(subtitle.url),
                    title: subtitle.language || undefined,
                    lang: subtitle.language || undefined,
                })),
                onPlaybackError,
            }
        }
        if (!library) {
            // The player would otherwise guess from the URL, and online HLS links may lack ".m3u8".
            return { externalSubtitles: NO_SUBTITLES, isHls: streamIsHls, onPlaybackError }
        }
        if (!current) return undefined
        return { ...current.plan, onPlaybackError }
    }, [current, directPlayPlan, directPlayPorts, directStream, library, conversion, hlsJsFor, ocrTracks, onPlaybackError, translated, usesHlsJs, serverUrl, source, streamIsHls, subtitleFonts])
}
