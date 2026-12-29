/**
 * Direct play (phase 1.5 spike, default since phase 2): the TV plays the
 * debrid link itself and reads the subtitles from the MKV with Range
 * requests (mkv/), instead of the server's direct stream reading them while
 * it relays the video.
 *
 * Per episode this reads the file's header (tracks, Cues), hands the
 * player streamed subtitle tracks that fill in as lines are read (the same
 * shape the server's direct stream gives, so JASSUB/libass draws ASS and
 * SRT shows as text), and records what worked and what didn't for the
 * diagnostics panel ("Playback stats") and the log, with the time each
 * step of the start took (issue #53). Only the header is read before the
 * <video> gets the link, without pacing. While the <video> loads, the lines
 * of the first seconds of the shown track are read (and small font sets),
 * and play() waits for them, capped (issue #58,
 * direct-play-first-subtitles.ts); every other subtitle and font read waits
 * for the first frame, paced, so it never holds it back. A failure is recorded
 * with its kind; the player then falls back to the server quietly, or opens
 * the diagnostics dialog in the test build (direct-play-policy.ts).
 */
import type { MpvFontData, MpvMediaEvent, MpvStreamedSubtitleLine, MpvStreamedSubtitles } from "@/platform/player"
import { logger } from "@/lib/utils/logger"
import { toast } from "@/lib/utils/toast"
import { canUseRelayRanges, createRelayRangeReader } from "@/lib/webos/luna-range"
import React from "react"
import { describeStreamCodecs, directStreamChapters } from "@/lib/player/direct-stream"
import { describeRanges, directPlayDiagnostics, summarizeDiagnostics } from "../domain/direct-play-diagnostics"
import { createStartupTiming, type FirstSubtitlesTiming, markStartup, type StartupMark, startupLogLine, startupSettled } from "../domain/direct-play-startup"
import { attachmentsBytes, FIRST_SUBTITLES_CAP_MS, FIRST_WINDOW_SEC, planFirstSubtitles, readFirstSubtitles, windowCues } from "@/lib/player/direct-play-first-subtitles"
import { DIRECT_PLAY_LOUD, rememberStartAudioTrack } from "@/lib/player/direct-play-mode"
import { createDirectPlayReaders } from "../domain/direct-play-readers"
import { type DirectPlayFailureKind, mediaErrorCause, readFailureCause } from "../domain/direct-play-policy"
import { isFontAttachment, isTextSubtitle, type MkvIndex, MkvError, readAttachedFiles, readMkvIndex, type RangeReader, toMkvMetadata } from "../domain/mkv/mkv-demux"
import { createFetchRangeReader, isFatalRangeError, RangeFetchError, type ReaderEvent } from "../domain/mkv/range-reader"
import { createSubtitleExtractor, type SubtitleExtractor } from "../domain/mkv/subtitle-extractor"
import type { DirectPlaySource } from "../domain/direct-play-source"
import { conversionNotice, serverConversionReasons } from "../domain/server-conversion"
import { mkvAudioCodec } from "@/lib/webos/tv-audio"
import type { DirectPlayDependencies, DirectPlayPlan, DirectPlayPorts, DirectPlaySession } from "../application/ports"

const log = logger("direct-play")

/** Past this the video starts without the file's subtitles (and says so); reads are paced and may back off. */
const HEADER_TIMEOUT_MS = 25_000
/** Attachments bigger than this are not read (all fonts come in one go). */
const MAX_ATTACHMENTS_BYTES = 40 * 1024 * 1024
/**
 * Subtitle and font reads wait for the first frame (they would share the
 * connection with the <video>'s first reads), or this long after the
 * <video> got the link when no frame came.
 */
const FIRST_FRAME_WAIT_MS = 8000
/**
 * Least time between two subtitle/header/font requests to the CDN, which
 * throttles a client whose <video> also streams from it. Build-time
 * override: EXPO_PUBLIC_DIRECT_PLAY_MIN_GAP_MS.
 */
const MIN_GAP_MS = Number(process.env.EXPO_PUBLIC_DIRECT_PLAY_MIN_GAP_MS) || 1000
/** The relay service takes at most this per call. */
const RELAY_CALL_BYTES = 1024 * 1024
const SUMMARY_INTERVAL_MS = 60_000
const POLL_MS = 1000

function describeError(error: unknown): string {
    if (error instanceof RangeFetchError) {
        switch (error.kind) {
            case "cors": return "CORS on subtitle fetch (the CDN doesn't allow this app to read the file)"
            case "no-range": return "the CDN ignored HTTP Range requests"
            case "http": return `the CDN answered ${error.message}${error.status === 403 || error.status === 410 ? " (link expired?)" : ""}`
            case "timeout": return `the CDN did not answer (${error.message})`
            case "relay": return `the app's relay service failed (${error.message})`
            case "rate-limit": return `the CDN kept rate-limiting the reads (${error.message})`
            default: return `network error (${error.message})`
        }
    }
    if (error instanceof MkvError) return `the file could not be parsed (${error.message})`
    return error instanceof Error ? error.message : String(error)
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms / 1000} s`)), ms)
        promise.then(value => {
            clearTimeout(timer)
            resolve(value)
        }, error => {
            clearTimeout(timer)
            reject(error)
        })
    })
}

/** A reader whose reads are counted in the diagnostics. */
function countingRead(event: ReaderEvent) {
    directPlayDiagnostics.update(d => ({
        reads: {
            count: d.reads.count + 1,
            failed: d.reads.failed + (event.error ? 1 : 0),
            bytes: d.reads.bytes + event.bytes,
            totalMs: d.reads.totalMs + event.ms,
            maxMs: Math.max(d.reads.maxMs, event.ms),
        },
    }))
}

/** The streamed tracks the web player shows; lines are kept for players that subscribe later. */
function createLineStore(tracks: MpvStreamedSubtitles["tracks"]) {
    const lines: MpvStreamedSubtitleLine[] = []
    const listeners = new Set<(lines: MpvStreamedSubtitleLine[]) => void>()
    return {
        streamed: {
            tracks,
            subscribe: (listener) => {
                if (lines.length > 0) listener(lines.slice())
                listeners.add(listener)
                return () => {
                    listeners.delete(listener)
                }
            },
        } satisfies MpvStreamedSubtitles,
        push: (received: MpvStreamedSubtitleLine[]) => {
            lines.push(...received)
            for (const listener of listeners) listener(received)
        },
        clear: () => {
            listeners.clear()
            lines.length = 0
        },
    }
}

function createFontStore(): MpvFontData & { add: (font: Uint8Array) => void; clear: () => void } {
    const fonts: Uint8Array[] = []
    const listeners = new Set<(fonts: Uint8Array[]) => void>()
    return {
        current: () => fonts.slice(),
        subscribe: (listener) => {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
        add: (font) => {
            fonts.push(font)
            for (const listener of listeners) listener([font])
        },
        clear: () => {
            listeners.clear()
            fonts.length = 0
        },
    }
}

/**
 * The session's readers (direct-play-readers.ts), on the page's fetch, or
 * on the relay service once CORS turned out to block fetch: `startup` for
 * the header, `reader` for subtitles and fonts once `firstFrame` opens.
 */
function createSessionReader(url: string) {
    let relay: RangeReader | null = null
    const fetchReader = createFetchRangeReader(url, { onRead: countingRead })
    const readers = createDirectPlayReaders({
        read: (start, length) => (relay ?? fetchReader).read(start, length),
        size: () => (relay ?? fetchReader).size(),
    }, {
        minGapMs: MIN_GAP_MS,
        // Over the relay, each call is at most 1 MiB.
        maxCallBytes: () => relay ? RELAY_CALL_BYTES : null,
        onStats: network => directPlayDiagnostics.update({ network }),
    })
    return {
        ...readers,
        useRelay: () => {
            relay = createRelayRangeReader(url, countingRead)
        },
    }
}

type SessionReader = ReturnType<typeof createSessionReader>

/** Reads the header with the page's fetch, or through the relay service when CORS blocks that. */
async function openFile(url: string, mark: (step: StartupMark) => void): Promise<{ session: SessionReader; index: MkvIndex; path: "fetch" | "relay" }> {
    const began = Date.now()
    const session = createSessionReader(url)
    // readMkvIndex's steps (ebml, seekhead, tracks, cues) are startup marks too.
    const onStep = mark
    try {
        const index = await withTimeout(readMkvIndex(session.startup, { onStep }), HEADER_TIMEOUT_MS, "Reading the file's header")
        directPlayDiagnostics.update(d => ({
            headerMs: Date.now() - began,
            headerRequests: d.reads.count,
            headerBytes: d.reads.bytes,
            cors: [...d.cors, "fetch with Range from the app works (the CDN allows this origin)"],
        }))
        return { session, index, path: "fetch" }
    } catch (error) {
        if (!(error instanceof RangeFetchError && error.kind === "cors")) throw error
        directPlayDiagnostics.update(d => ({ cors: [...d.cors, "fetch with Range is blocked by CORS"] }))
        if (!canUseRelayRanges()) throw error
        log.warning("CORS blocks the subtitle reads; using the app's relay service for them")
        if (DIRECT_PLAY_LOUD) toast.warning("Direct play: CORS blocks reading subtitles from the CDN, so they go through the app's service (video still direct).", { visibilityTime: 6000 })
        const relayBegan = Date.now()
        session.useRelay()
        const index = await withTimeout(readMkvIndex(session.startup, { onStep }), HEADER_TIMEOUT_MS * 2, "Reading the file's header through the service")
        directPlayDiagnostics.update(d => ({
            headerMs: Date.now() - relayBegan,
            headerRequests: d.reads.count,
            headerBytes: d.reads.bytes,
            cors: [...d.cors, "the relay service reads the ranges fine"],
        }))
        return { session, index, path: "relay" }
    }
}

/**
 * Fonts the file carries: the Attachments element in a few large reads,
 * handed to libass as they come. True when they were handed over.
 */
async function loadFonts(reader: RangeReader, index: MkvIndex, store: ReturnType<typeof createFontStore>, cancelled: () => boolean, mark: (step: StartupMark) => void): Promise<boolean> {
    if (!index.attachmentsElement) return true
    try {
        const files = await readAttachedFiles(reader, index, { maxBytes: MAX_ATTACHMENTS_BYTES, chunkBytes: 6 * 1024 * 1024 })
        if (cancelled()) return false
        mark("fontsRead")
        if (files === null) {
            directPlayDiagnostics.update(d => ({ fonts: { ...d.fonts, error: `attachments over ${MAX_ATTACHMENTS_BYTES / 1048576} MiB, not read` } }))
            return false
        }
        const fonts = files.filter(isFontAttachment)
        directPlayDiagnostics.update(d => ({ fonts: { ...d.fonts, listed: fonts.length } }))
        for (const font of fonts) {
            store.add(font.data)
            directPlayDiagnostics.update(d => ({ fonts: { ...d.fonts, loaded: d.fonts.loaded + 1, bytes: d.fonts.bytes + font.data.length } }))
        }
        // libass gets them now if it runs, or when it starts (after the first frame).
        mark("fontsLoaded")
        return true
    } catch (error) {
        directPlayDiagnostics.update(d => ({ fonts: { ...d.fonts, error: describeError(error) } }))
        return false
    }
}

type BrowserAudioTrackList = { length: number; [index: number]: { enabled: boolean; label?: string; language?: string }; addEventListener?: (type: string, listener: () => void) => void; removeEventListener?: (type: string, listener: () => void) => void }

/** The <video> events a start is timed with. */
export type StartupVideoEvent = "loadstart" | "loadedmetadata" | "canplay" | "playing" | "pause" | "timeupdate" | "error"

/**
 * Follows the page's <video> for the diagnostics: buffering, seeks, errors,
 * audio tracks, and the events of the start (`onStartupEvent`).
 */
function watchVideo(cancelled: () => boolean, onBuffering: (buffering: boolean) => void, onStartupEvent: (type: StartupVideoEvent, video: HTMLVideoElement) => void): { attach: () => void; stop: () => void } {
    let video: HTMLVideoElement | null = null
    let seekStarted = 0
    let lastTime = 0
    let awaitingPlaying = false
    const detach: Array<() => void> = []

    const audioList = () => (video as (HTMLVideoElement & { audioTracks?: BrowserAudioTrackList }) | null)?.audioTracks ?? null
    const enabledAudio = (list: BrowserAudioTrackList) => {
        for (let i = 0; i < list.length; i++) if (list[i].enabled) return i
        return -1
    }

    const attach = (element: HTMLVideoElement) => {
        video = element
        const on = (type: string, listener: () => void) => {
            element.addEventListener(type, listener)
            detach.push(() => element.removeEventListener(type, listener))
        }
        for (const type of ["loadstart", "loadedmetadata", "canplay", "playing", "pause", "timeupdate", "error"] as const) {
            on(type, () => onStartupEvent(type, element))
        }
        // The background subtitle reads give the video the line while it buffers or seeks.
        on("waiting", () => onBuffering(true))
        on("seeking", () => {
            onBuffering(true)
            seekStarted = Date.now()
            awaitingPlaying = true
            directPlayDiagnostics.update(d => ({ seeks: d.seeks + 1, lastSeek: { from: lastTime, to: element.currentTime, seekedMs: null, playingMs: null } }))
        })
        on("seeked", () => {
            const ms = Date.now() - seekStarted
            directPlayDiagnostics.update(d => d.lastSeek ? { lastSeek: { ...d.lastSeek, seekedMs: ms } } : {})
        })
        on("playing", () => {
            onBuffering(false)
            if (!awaitingPlaying) return
            awaitingPlaying = false
            const ms = Date.now() - seekStarted
            directPlayDiagnostics.update((d) => {
                if (!d.lastSeek) return {}
                const seek = { ...d.lastSeek, playingMs: ms }
                log.info("Seek", { from: Math.round(seek.from), to: Math.round(seek.to), seekedMs: seek.seekedMs, playingMs: ms })
                return { lastSeek: seek }
            })
        })
        on("timeupdate", () => {
            if (!element.seeking) lastTime = element.currentTime
        })
        on("error", () => {
            const error = element.error
            if (!error) return
            const mediaError = { code: error.code, message: error.message || "" }
            directPlayDiagnostics.update({ mediaError })
            log.error("MediaError on direct play", mediaError)
        })
        const list = audioList()
        if (list?.addEventListener) {
            const onChange = () => {
                const enabled = enabledAudio(list)
                const track = list[enabled]
                const label = track ? `#${enabled} ${track.language || ""} ${track.label || ""}`.trim() : "none"
                log.info("Audio track changed", { enabled, count: list.length })
                directPlayDiagnostics.update(d => ({ audioApi: { ...d.audioApi, enabled, count: list.length, changes: d.audioApi.changes + 1, lastChange: label } }))
            }
            list.addEventListener("change", onChange)
            detach.push(() => list.removeEventListener?.("change", onChange))
        }
    }

    /** Finds the <video> (again, when it was replaced). */
    const find = () => {
        if (cancelled() || (video && video.isConnected)) return !!video
        const element = typeof document !== "undefined" ? document.querySelector("video") : null
        if (!element) return false
        for (const off of detach.splice(0)) off()
        attach(element)
        return true
    }
    find()

    const poll = setInterval(() => {
        if (cancelled()) return
        if (!find()) return
        const element = video!
        const list = audioList()
        directPlayDiagnostics.update(d => ({
            buffered: describeRanges(element.buffered),
            readyState: element.readyState,
            networkState: element.networkState,
            videoSize: element.videoWidth ? `${element.videoWidth}×${element.videoHeight}` : null,
            audioApi: { ...d.audioApi, available: !!list, count: list?.length ?? 0, enabled: list ? enabledAudio(list) : -1 },
        }))
    }, POLL_MS)

    return {
        // Called when the <video> gets the link, so none of its first events is missed.
        attach: () => {
            find()
        },
        stop: () => {
            clearInterval(poll)
            for (const off of detach) off()
        },
    }
}

function logSummary(reason: string) {
    const lines = summarizeDiagnostics(directPlayDiagnostics.get())
    log.info(`Direct play summary (${reason})\n${lines.join("\n")}`)
}

/**
 * Starts the direct-play session for `source`: resolves the plan once the
 * header is read (or failed, then without the file's subtitles).
 */
async function startSession(source: DirectPlaySource, startSec: number, isCurrent: () => boolean, deps: DirectPlayDependencies): Promise<DirectPlaySession> {
    directPlayDiagnostics.reset(source.id)
    if (source.directRetryAttempt) directPlayDiagnostics.update({ directRetries: source.directRetryAttempt })
    log.info("Direct play: reading the file's header", { sourceId: source.id, mediaId: source.mediaId, episodeNumber: source.episodeNumber })

    let disposed = false
    const cancelled = () => disposed || !isCurrent()
    // Whether the server can convert (#100), asked now so a later fall back through the server knows.
    const serverConverts = deps.serverConvertsForTV()

    // The start's timings (issue #53), logged once when it settled.
    directPlayDiagnostics.update({ startup: createStartupTiming(Date.now(), source.linkReceivedAt) })
    let startupLogged = false
    let expectSubtitles = false
    let expectFonts = false
    const logStartup = (force = false) => {
        const timing = directPlayDiagnostics.get().startup
        if (startupLogged || !timing) return
        if (!force && !startupSettled(timing, { subtitles: expectSubtitles, fonts: expectFonts && !directPlayDiagnostics.get().fonts.error }, Date.now())) return
        startupLogged = true
        log.info(startupLogLine(timing))
    }
    const mark = (step: StartupMark) => {
        if (disposed) return
        directPlayDiagnostics.update((d) => {
            if (!d.startup || d.startup.marks[step] !== undefined) return {}
            const startup = markStartup(d.startup, step, Date.now())
            if (step === "playing") startup.requestsBeforeFirstFrame = d.reads.count
            if (step === "header") {
                startup.headerRequests = d.reads.count
                startup.headerBytes = d.reads.bytes
            }
            return { startup }
        })
        logStartup()
    }
    mark("player")
    // Logged by now at the latest, with what is missing shown as "-".
    const startupLogTimer = setTimeout(() => logStartup(true), 30_000)

    let pauseBackground: (buffering: boolean) => void = () => {}
    let openFirstFrame: (why: string) => void = () => {}
    // play() waits for the first subtitle lines: a paused, ready <video> is not the first frame then.
    let holdingStart = false
    // Video events count for the start only after the <video> got this link (not a previous episode's).
    let loading = false
    const onStartupEvent = (type: StartupVideoEvent, video: HTMLVideoElement) => {
        if (cancelled()) return
        if (type === "loadstart") {
            if (directPlayDiagnostics.get().startup?.marks.plan !== undefined) loading = true
        }
        if (!loading) return
        switch (type) {
            case "loadstart":
            case "loadedmetadata":
            case "canplay":
                mark(type)
                // Ready and left paused (no autoplay): no frame is coming by itself.
                if (type === "canplay" && video.paused && !holdingStart) openFirstFrame("ready, paused")
                break
            case "playing":
                mark("playing")
                openFirstFrame("first frame")
                break
            case "pause":
                if (video.readyState >= 2) openFirstFrame("paused with a picture")
                break
            case "timeupdate":
                if (video.currentTime > 0 && !video.seeking) mark("timeupdate")
                break
            case "error":
                openFirstFrame("video error")
                break
        }
    }
    const watcher = watchVideo(cancelled, buffering => pauseBackground(buffering), onStartupEvent)
    const summaryTimer = setInterval(() => logSummary("periodic"), SUMMARY_INTERVAL_MS)
    const fonts = createFontStore()
    let extractor: SubtitleExtractor | null = null
    let lineStore: ReturnType<typeof createLineStore> | null = null

    const fail = (what: string, error: unknown, kind: DirectPlayFailureKind) => {
        const failure = `Direct play failed: ${what}: ${describeError(error)}`
        log.error(failure)
        directPlayDiagnostics.error(failure)
        directPlayDiagnostics.update({ failure, failureKind: kind, failurePositionSec: currentVideoTime(), failureCause: readFailureCause(error) })
    }

    let firstFrameTimer: ReturnType<typeof setTimeout> | null = null
    const dispose = () => {
        if (disposed) return
        logStartup(true)
        logSummary("episode closed")
        disposed = true
        extractor?.stop()
        lineStore?.clear()
        fonts.clear()
        watcher.stop()
        clearInterval(summaryTimer)
        if (firstFrameTimer !== null) clearTimeout(firstFrameTimer)
        clearTimeout(startupLogTimer)
    }

    const plan: DirectPlayPlan = {
        externalSubtitles: [],
        // The <video> starts where the player would seek to (a Continue watching resume), so the
        // first subtitle lines are read for the right place.
        startPosition: startSec > 0 ? startSec : undefined,
        subtitleFontData: fonts,
        mediaInfoSummary: { mode: "direct", reasons: ["direct play: debrid link on the TV"] },
    }

    let opened: Awaited<ReturnType<typeof openFile>>
    try {
        opened = await openFile(source.url, mark)
    } catch (error) {
        if (error instanceof MkvError) {
            // Not a Matroska file we can read (an MP4, say): it plays as it is, without the file's subtitles.
            log.info("Direct play: not a readable MKV, playing without the file's subtitles", { error: describeError(error) })
            directPlayDiagnostics.error(`not a readable MKV: ${describeError(error)}`)
        } else {
            fail("reading the file's header", error, "header")
        }
        mark("plan")
        watcher.attach()
        return { id: source.id, plan, dispose }
    }
    mark("header")
    const { session: readers, index, path } = opened
    const reader = readers.reader
    const metadata = toMkvMetadata(index)
    const codecs = describeStreamCodecs(metadata)
    const subtitleTracks = index.tracks.filter(track => track.kind === "subtitle")
    directPlayDiagnostics.update({
        readerPath: path,
        container: { docType: index.docType, muxingApp: index.muxingApp, writingApp: index.writingApp, durationSec: index.durationSec, hasCues: index.hasCues },
        video: { codec: codecs.video, resolution: codecs.resolution, problems: codecs.videoProblems },
        subtitleTracks: subtitleTracks.map(track => ({
            number: track.number,
            codec: track.codecId,
            language: track.languageIETF || track.language,
            title: track.name,
            supported: isTextSubtitle(track) && !track.unsupportedEncoding,
        })),
        audioTracks: index.tracks.filter(track => track.kind === "audio").map(track => ({
            number: track.number,
            codec: track.codecId,
            language: track.languageIETF || track.language,
            title: track.name,
            default: track.default,
        })),
    })
    log.info("Direct play: header read", {
        path,
        docType: index.docType,
        writingApp: index.writingApp,
        hasCues: index.hasCues,
        cues: index.cues.length,
        video: codecs.video,
        resolution: codecs.resolution,
        audio: codecs.audio,
        subtitles: subtitleTracks.map(track => `${track.number}:${track.codecId}:${track.language ?? ""}`),
        attachments: index.attachments.length,
        headerMs: directPlayDiagnostics.get().headerMs,
    })

    // Garceslab Anime (#100): a release this TV can't play as it is (Hi10p, only DTS/TrueHD/FLAC 5.1
    // audio, no seek index) goes to the server's conversion at once instead of failing first, when
    // the server has it; an older server leaves it as before.
    const audioTracks = (metadata.audioTracks ?? []).map(track => ({
        number: track.number,
        codec: mkvAudioCodec(track.codecID),
        channels: track.audio?.Channels || undefined,
        language: track.languageIETF || track.language || undefined,
        title: track.name || undefined,
    }))
    // The track in the profile's language: a start through the server asks for it.
    const preferredNumber = deps.preferredAudioTrack(audioTracks.map(track => ({ id: track.number, language: track.language, title: track.title })))
    const preferredAudio = audioTracks.find(track => track.number === preferredNumber) ?? null
    rememberStartAudioTrack(source.mediaId, source.episodeNumber, preferredAudio?.number ?? null)
    const conversionReasons = serverConversionReasons({
        videoProblems: codecs.videoProblems,
        audio: audioTracks,
        hasCues: index.hasCues,
        preferredAudio,
    })
    if (conversionReasons.length > 0 && await serverConverts && !cancelled()) {
        const notice = conversionNotice(conversionReasons)
        log.info("Direct play: the server converts this release", { reasons: conversionReasons })
        directPlayDiagnostics.update({ failure: notice, failureKind: "format", failureCause: "unsupported", failurePositionSec: 0 })
        mark("plan")
        return { id: source.id, plan, dispose }
    }

    const readable = subtitleTracks.filter(track => isTextSubtitle(track) && !track.unsupportedEncoding)
    lineStore = createLineStore(readable.map(track => ({
        number: track.number,
        title: track.name || undefined,
        lang: track.languageIETF || track.language || undefined,
        codec: track.codecId,
        forced: track.forced || undefined,
        // CodecPrivate is the script header; muxers often end it with a NUL.
        header: metadata.subtitleTracks?.find(item => item.number === track.number)?.codecPrivate?.replace(/\u0000+$/, "") || undefined,
    })))
    const store = lineStore

    extractor = createSubtitleExtractor({
        reader,
        index,
        isFatal: isFatalRangeError,
        onLines: (lines) => {
            if (cancelled()) return
            store.push(lines)
            if (lines.length > 0) mark("firstLines")
        },
        onStats: stats => directPlayDiagnostics.update({ extractor: stats }),
        onFatal: error => fail("reading subtitles", error, "subtitles"),
    })
    const subtitleReader = extractor
    expectSubtitles = readable.length > 0 && subtitleReader.stats().strategy !== "none"
    expectFonts = !!index.attachmentsElement

    // The shown track's first lines (and small font sets) are read now, while the <video> loads,
    // and play() waits for them, at most FIRST_SUBTITLES_CAP_MS after the video could start (issue #58).
    const prefs = deps.getPlayerPreferences()
    const firstPlan = planFirstSubtitles({
        tracks: store.streamed.tracks,
        prefs,
        strategy: subtitleReader.stats().strategy,
        attachmentsBytes: attachmentsBytes(index),
    })
    const setFirstSubtitles = (change: Partial<FirstSubtitlesTiming>) => {
        if (disposed) return
        directPlayDiagnostics.update(d => d.startup
            ? { startup: { ...d.startup, firstSubtitles: { capMs: FIRST_SUBTITLES_CAP_MS, ...d.startup.firstSubtitles, ...change } } }
            : {})
        logStartup()
    }
    const fontsEarly = firstPlan.wait && firstPlan.fonts
    if (!firstPlan.wait) {
        setFirstSubtitles({ skipped: firstPlan.reason })
    } else {
        holdingStart = true
        const cues = windowCues(index, firstPlan.track.number, startSec)
        setFirstSubtitles({
            track: firstPlan.track.number,
            trackLang: firstPlan.track.lang,
            fromSec: startSec,
            windowSec: FIRST_WINDOW_SEC,
            cuesInWindow: cues.inWindow,
            nextLineSec: cues.nextLineSec,
            fonts: firstPlan.fonts,
        })
        // Before the seek below, so the usual reads are planned after these (nothing is read twice).
        const ready = readFirstSubtitles({
            extractor: subtitleReader,
            reader: readers.startup,
            track: firstPlan.track.number,
            startSec,
            loadFonts: firstPlan.fonts ? () => loadFonts(readers.startup, index, fonts, cancelled, mark) : undefined,
        }).then((result) => {
            if (cancelled()) return
            log.info("Direct play: first subtitle lines read", { track: firstPlan.track.number, lines: result.lines, requests: result.requests, missed: result.missed, fonts: result.fonts, error: result.error })
            setFirstSubtitles({ readyAt: Date.now(), lines: result.lines, requests: result.requests, missed: result.missed, fontsReady: firstPlan.fonts && result.fonts, error: result.error })
        })
        plan.startHold = {
            ready,
            maxWaitMs: FIRST_SUBTITLES_CAP_MS,
            onRelease: (release) => {
                if (cancelled()) return
                holdingStart = false
                const recorded = directPlayDiagnostics.get().startup?.firstSubtitles?.release
                if (recorded && recorded.reason !== "cancelled") return
                log.info("Direct play: play starts", { reason: release.reason, waitedMs: release.waitedMs, capMs: FIRST_SUBTITLES_CAP_MS })
                setFirstSubtitles({ release: { reason: release.reason, waitedMs: release.waitedMs, at: Date.now() } })
            },
        }
    }

    // Its first read waits for the first frame (the reader's gate).
    subtitleReader.seek(startSec)
    pauseBackground = buffering => subtitleReader.setBackgroundPaused(buffering)
    openFirstFrame = (why) => {
        if (readers.firstFrame.isOpen() || cancelled()) return
        log.info("Direct play: subtitle and font reads start", { why })
        mark("subtitleReads")
        readers.firstFrame.open()
        // Queued after the playhead's subtitle read, on the same paced queue (unless read with the first lines).
        if (!fontsEarly) void loadFonts(reader, index, fonts, cancelled, mark)
    }
    firstFrameTimer = setTimeout(() => openFirstFrame(`no first frame after ${FIRST_FRAME_WAIT_MS / 1000} s`), FIRST_FRAME_WAIT_MS)

    plan.streamedSubtitles = store.streamed
    plan.audioTracks = codecs.audioTracks
    plan.chapters = directStreamChapters(metadata)
    plan.mediaInfoSummary = {
        mode: "direct",
        reasons: ["direct play: debrid link on the TV", ...codecs.videoProblems],
        videoCodec: codecs.video,
        audioCodec: codecs.audio.join(", ") || undefined,
        resolution: codecs.resolution,
    }
    plan.onMediaEvent = (event: MpvMediaEvent) => {
        if (cancelled()) return
        if (event.type === "loadedmetadata" || event.type === "seeked") subtitleReader.seek(event.currentTime)
        else subtitleReader.update(event.currentTime)
    }
    if (subtitleTracks.length > readable.length) {
        directPlayDiagnostics.error(`${subtitleTracks.length - readable.length} subtitle track(s) are image-based or encoded and not read on the TV`)
    }
    mark("plan")
    watcher.attach()
    return { id: source.id, plan, dispose }
}

/**
 * The direct-play plan for a `directPlay` source, or null while its header
 * is read (and for other sources).
 */
function useDirectPlaySession(source: DirectPlaySource | null, startSec: number, deps: DirectPlayDependencies): DirectPlaySession | null {
    const [session, setSession] = React.useState<DirectPlaySession | null>(null)
    const latest = React.useRef(source)
    latest.current = source
    // Read when the session starts; a resume point known later is the player's seek, as before.
    const latestStart = React.useRef(startSec)
    latestStart.current = startSec
    const id = source?.directPlay ? source.id : null

    React.useEffect(() => {
        const current = latest.current
        if (!id || !current) {
            setSession(null)
            return
        }
        let active = true
        let started: DirectPlaySession | null = null
        void startSession(current, latestStart.current, () => active, deps).then((created) => {
            if (!active) {
                created.dispose()
                return
            }
            started = created
            setSession(created)
        })
        return () => {
            active = false
            started?.dispose()
            directPlayDiagnostics.reset(null)
        }
    }, [id])

    return session?.id === id ? session : null
}

/**
 * For the player's error handler: a MediaError on direct play. The test build
 * shows it plainly; the normal build reports it handled (`true`), as the
 * player starts the episode again through the server (or shows its error
 * screen when it can't).
 */
export function directPlayErrorMessage(error: { message: string; code?: number; position?: number }): true | string {
    const failure = `Direct play failed: the TV's player reported ${error.code !== undefined ? `MediaError ${error.code}` : "an error"}${error.message ? ` (${error.message})` : ""}`
    directPlayDiagnostics.update({
        failure,
        failureKind: "video",
        failureCause: mediaErrorCause(error.code),
        failurePositionSec: error.position ?? currentVideoTime(),
        mediaError: { code: error.code ?? 0, message: error.message },
    })
    log.error(failure)
    logSummary("playback error")
    return DIRECT_PLAY_LOUD ? failure : true
}

function currentVideoTime(): number {
    const video = typeof document !== "undefined" ? document.querySelector("video") : null
    return video && Number.isFinite(video.currentTime) ? video.currentTime : 0
}

/**
 * Direct play's port, implemented here: the session hook and the error
 * handler, with what the session reads from the player (`deps`, filled by
 * src/composition/providers/direct-play-provider.tsx). A fixed object, made
 * once: the session runs exactly as it did when the plan imported it.
 */
export function createDirectPlayPorts(deps: DirectPlayDependencies): DirectPlayPorts {
    return {
        useDirectPlaySession: (source, startSec = 0) => useDirectPlaySession(source, startSec, deps),
        directPlayErrorMessage,
    }
}
