import { DIRECT_PLAY, rememberResolvedDebridRelease, takeDirectRetry } from "@/lib/player/direct-play-mode"
import { getServerBaseUrl } from "@/api/client/server-url"
import { subscribeWsMessage, type WebsocketMessage } from "@/api/components/websocket-hub"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type {
    DebridClient_StreamState,
    HibikeTorrent_AnimeTorrent,
    Torrentstream_TorrentStatus,
} from "@/api/generated/types"
import { usePlaybackCancelManualTracking } from "@/api/hooks/playback_manager.hooks"
import { useServerUrl } from "@/atoms/server.atoms"
import { logger } from "@/lib/utils/logger"
import { toast } from "@/lib/utils/toast"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "expo-router"
import { useAtom } from "jotai"
import { useAtomValue, useSetAtom } from "jotai/react"
import React from "react"
import { Platform } from "react-native"
import { NATIVE_PLAYER_EVENT, type NativePlayerServerEvent, parseNativePlayerEvent, terminateDirectStream } from "@/lib/player/direct-stream"
import { forgetKeptStream } from "@/lib/player/kept-direct-stream"
import { openExternalPlayerURL } from "@/lib/player/external-players"
import { episodeNotFoundFailure, failureEventApplies, recordStartFailure, streamStarts } from "@/features/stream-start"
import { recordQuietStop, START_STOPPED_STATUS, streamStartStepLabel } from "@/features/stream-start"
import { stoppedMayBeCurrentStart, streamStartGate } from "@/shared/utils/start-gate"
import { parseTranslationStatus } from "@/features/subtitle-translation"
import { isHlsWatch } from "@/features/direct-play"
import { GENERIC_START_ERROR_MESSAGE, serverErrorRetryable, startErrorText } from "@/shared/utils/server-errors"
import {
    type ActiveStreamSession,
    activeStreamSessionAtom,
    type ActiveStreamSessionStatus,
    currentPlaybackSourceAtom,
    debridStreamStateAtom,
    directStreamLoadingMessageAtom,
    getTorrentStreamLoadingLabel,
    isTorrentStreamLoadingState,
    playerErrorAtom,
    playerLoadingMessageAtom,
    playerOpenAtom,
    resolvePlaybackMetadataFromCache,
    type StreamSessionMode,
    streamSessionModeAtom,
    streamStartErrorAtom,
    torrentStreamIsLoadedAtom,
    torrentStreamIsPreparingAtom,
    type TorrentStreamLoadingState,
    torrentStreamLoadingStateAtom,
    torrentStreamLoadingTorrentNameAtom,
    type TorrentStreamPendingInfo,
    torrentStreamPendingInfoAtom,
    torrentStreamStatusAtom,
} from "@/lib/player/session-state"
import type { MobilePlaybackSource } from "@/lib/player/types"


/** How long after a new start a torrent "stopped" is taken to be about the previous stream. */
const STOPPED_GRACE_MS = 15_000
/** What the server sends a direct stream's player; "terminate" asks it to close. */
const VIDEOCORE_EVENT = "videocore"

const log = logger("player-session")
const TORRENT_STREAM_LOADING_FALLBACK_DELAY = 500

/**
 * What the listener reads from the player's own preferences: the external
 * player chosen in the settings, if any. createPlayerApi (player-api.ts) sets
 * it from the preferences, once, before anything renders.
 */
export type SessionPreferences = { externalPlayerTemplate(): string | null | undefined }
let preferences: SessionPreferences = { externalPlayerTemplate: () => null }

export function setSessionPreferences(next: SessionPreferences) {
    preferences = next
}


type TorrentStreamSocketPayload = {
    state?: string
    data?: unknown
}

type TorrentStreamLoadingPayload = {
    state?: string
    torrentBeingLoaded?: string | null
}

type ActiveStreamSessionUpdate = {
    status: ActiveStreamSessionStatus
    message?: string | null
    torrentName?: string | null
}

type ExternalPlayerOpenURLPayload = {
    url?: string
    mediaId?: number
    episodeNumber?: number
    mediaTitle?: string
    /** Garceslab Anime server: the release and file a direct debrid stream resolved. */
    torrent?: HibikeTorrent_AnimeTorrent
    fileId?: string
    /** Garceslab Anime server: the file's automatic Spanish subtitle translation (subtranslate.JobStatus). */
    subtitleTranslation?: unknown
}


function parseTorrentStreamLoadingPayload(data: unknown): {
    state: TorrentStreamLoadingState | null
    torrentBeingLoaded: string | null
} {
    if (typeof data === "string") {
        return {
            state: isTorrentStreamLoadingState(data) ? data : null,
            torrentBeingLoaded: null,
        }
    }

    if (typeof data === "object" && data !== null) {
        const payload = data as TorrentStreamLoadingPayload
        return {
            state: typeof payload.state === "string" && isTorrentStreamLoadingState(payload.state)
                ? payload.state
                : null,
            torrentBeingLoaded: typeof payload.torrentBeingLoaded === "string"
                ? payload.torrentBeingLoaded
                : null,
        }
    }

    return {
        state: null,
        torrentBeingLoaded: null,
    }
}

function getActiveStreamSessionFromPending(
    pending: TorrentStreamPendingInfo,
    streamMode: StreamSessionMode,
    update: ActiveStreamSessionUpdate,
): ActiveStreamSession {
    const title = pending.media?.title?.userPreferred
        || pending.media?.title?.romaji
        || pending.media?.title?.english
        || `Anime #${pending.mediaId}`
    const episodeTitle = pending.episode?.episodeTitle || pending.episode?.displayTitle
    const subtitle = episodeTitle
        ? `Episode ${pending.episodeNumber} · ${episodeTitle}`
        : `Episode ${pending.episodeNumber}`
    const now = Date.now()

    return {
        streamMode,
        mediaId: pending.mediaId,
        episodeNumber: pending.episodeNumber,
        title,
        subtitle,
        startedAt: now,
        updatedAt: now,
        ...update,
    }
}

function getFallbackActiveStreamCopy(streamMode: StreamSessionMode,
    update: ActiveStreamSessionUpdate,
): Pick<ActiveStreamSession, "title" | "subtitle"> {
    if (streamMode === "debrid") {
        return {
            title: "Debrid streaming",
            subtitle: update.torrentName && update.torrentName !== "-" ? update.torrentName : "Ongoing",
        }
    }

    return {
        title: "Torrent streaming",
        subtitle: "Ongoing",
    }
}

function getFallbackActiveStreamSession(
    streamMode: StreamSessionMode,
    update: ActiveStreamSessionUpdate,
): ActiveStreamSession {
    const now = Date.now()

    return {
        streamMode,
        mediaId: null,
        episodeNumber: null,
        ...getFallbackActiveStreamCopy(streamMode, update),
        isInferred: true,
        startedAt: now,
        updatedAt: now,
        ...update,
    }
}

function updateActiveStreamSession(
    current: ActiveStreamSession | null,
    pending: TorrentStreamPendingInfo | null,
    streamMode: StreamSessionMode,
    update: ActiveStreamSessionUpdate,
): ActiveStreamSession | null {
    const matchesPending = pending
        ? current?.streamMode === streamMode
        && current.mediaId === pending.mediaId
        && current.episodeNumber === pending.episodeNumber
        : current?.streamMode === streamMode
    const base = matchesPending
        ? current
        : pending
            ? getActiveStreamSessionFromPending(pending, streamMode, update)
            : getFallbackActiveStreamSession(streamMode, update)

    // socket status can outlive the launch screen after app reopen
    if (!base) return getFallbackActiveStreamSession(streamMode, update)

    return {
        ...base,
        ...update,
        torrentName: update.torrentName === undefined ? base.torrentName : update.torrentName,
        updatedAt: Date.now(),
    }
}

function updateActiveStreamSessionFromExternalPlayerPayload(
    current: ActiveStreamSession | null,
    pending: TorrentStreamPendingInfo | null,
    streamMode: StreamSessionMode,
    payload: ExternalPlayerOpenURLPayload,
): ActiveStreamSession {
    const update: ActiveStreamSessionUpdate = {
        status: "playing",
        message: "Streaming",
    }
    const base = (pending
        ? updateActiveStreamSession(current, pending, streamMode, update)
        : current?.streamMode === streamMode
            ? current
            : getFallbackActiveStreamSession(streamMode, update)) ?? getFallbackActiveStreamSession(streamMode, update)
    const mediaId = typeof payload.mediaId === "number" ? payload.mediaId : base?.mediaId ?? null
    const episodeNumber = typeof payload.episodeNumber === "number" ? payload.episodeNumber : base?.episodeNumber ?? null
    const title = typeof payload.mediaTitle === "string" && payload.mediaTitle.length > 0
        ? payload.mediaTitle
        : base?.title ?? getFallbackActiveStreamCopy(streamMode, update).title
    const subtitle = episodeNumber !== null
        ? `Episode ${episodeNumber}`
        : base?.subtitle ?? getFallbackActiveStreamCopy(streamMode, update).subtitle

    return {
        ...base,
        streamMode,
        mediaId,
        episodeNumber,
        title,
        subtitle,
        ...update,
        torrentName: base?.torrentName ?? null,
        updatedAt: Date.now(),
    }
}



/**
 * Listens for websocket events from the server and navigates to the player.
 *
 * Handles:
 * - `external-player-open-url` events (externalPlayerLink flow for torrent, debrid)
 *
 */
export function usePlayerEventListener() {
    const serverUrl = useServerUrl()
    const router = useRouter()
    const queryClient = useQueryClient()

    const [, setSource] = useAtom(currentPlaybackSourceAtom)
    const [, setPlayerOpen] = useAtom(playerOpenAtom)
    const [, setLoadingMessage] = useAtom(playerLoadingMessageAtom)
    const [, setError] = useAtom(playerErrorAtom)
    const [, setIsPreparing] = useAtom(torrentStreamIsPreparingAtom)
    const [, setPendingInfo] = useAtom(torrentStreamPendingInfoAtom)
    const [, setStreamSessionMode] = useAtom(streamSessionModeAtom)
    const [, setTorrentLoadingState] = useAtom(torrentStreamLoadingStateAtom)
    const [, setTorrentLoadingTorrentName] = useAtom(torrentStreamLoadingTorrentNameAtom)
    const [, setTorrentStatus] = useAtom(torrentStreamStatusAtom)
    const [, setTorrentIsLoaded] = useAtom(torrentStreamIsLoadedAtom)
    const [, setDebridStreamState] = useAtom(debridStreamStateAtom)
    const [, setActiveStreamSession] = useAtom(activeStreamSessionAtom)
    const [, setDirectStreamLoadingMessage] = useAtom(directStreamLoadingMessageAtom)
    const setStreamStartError = useSetAtom(streamStartErrorAtom)

    const { mutateAsync: cancelManualTrackingMutation } = usePlaybackCancelManualTracking({})
    // Read when the delayed cancel runs (the effect below isn't re-made for a new function).
    const cancelManualTrackingRef = React.useRef(cancelManualTrackingMutation)
    cancelManualTrackingRef.current = cancelManualTrackingMutation

    const pendingInfoRef = React.useRef<TorrentStreamPendingInfo | null>(null)
    const streamSessionModeRef = React.useRef<StreamSessionMode | null>(null)
    const loadingFallbackTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const cancelManualTrackingTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const lastStreamStateLogRef = React.useRef<string | null>(null)
    const pendingInfo = useAtomValue(torrentStreamPendingInfoAtom)
    const streamSessionMode = useAtomValue(streamSessionModeAtom)
    // The TV player starts the next episode itself and stays open for it.
    const playerOpen = useAtomValue(playerOpenAtom)
    const playerOpenRef = React.useRef(playerOpen)
    playerOpenRef.current = playerOpen
    /** When the pending start was set, to tell a "stopped" for the previous stream from one for it. */
    const pendingSinceRef = React.useRef(0)
    React.useEffect(() => {
        pendingInfoRef.current = pendingInfo
        if (pendingInfo) pendingSinceRef.current = Date.now()
    }, [pendingInfo])
    React.useEffect(() => {
        streamSessionModeRef.current = streamSessionMode
    }, [streamSessionMode])

    React.useEffect(() => {
            if (!serverUrl) return

            const clearLoadingFallback = () => {
                if (loadingFallbackTimer.current) {
                    clearTimeout(loadingFallbackTimer.current)
                    loadingFallbackTimer.current = null
                }
            }

            const clearCancelManualTrackingTimer = () => {
                if (cancelManualTrackingTimer.current) {
                    clearTimeout(cancelManualTrackingTimer.current)
                    cancelManualTrackingTimer.current = null
                }
            }

            const logStreamState = (mode: StreamSessionMode, state: string, failed = false, detail?: unknown) => {
                const key = `${mode}:${state}`
                if (lastStreamStateLogRef.current === key) return
                lastStreamStateLogRef.current = key

                const pending = pendingInfoRef.current
                const context = {
                    mode,
                    state,
                    mediaId: pending?.mediaId ?? null,
                    episodeNumber: pending?.episodeNumber ?? null,
                }
                if (failed) {
                    log.error("Stream state failed", context, detail)
                } else {
                    log.info("Stream state changed", context)
                }
            }

            const resetTorrentStreamState = () => {
                // A failed, aborted or stopped stream ends the start in flight.
                streamStarts.end()
                clearLoadingFallback()
                clearCancelManualTrackingTimer()
                streamSessionModeRef.current = null
                setIsPreparing(false)
                setPendingInfo(null)
                setStreamSessionMode(null)
                setTorrentLoadingState(null)
                setTorrentLoadingTorrentName(null)
                setTorrentStatus(null)
                setTorrentIsLoaded(false)
                setDebridStreamState(null)
                setActiveStreamSession(null)
                setDirectStreamLoadingMessage(null)
            }

            /** Opens the player on a stream the server says is ready (external player link or direct stream). */
            const openStreamInPlayer = (
                resolvedUrl: string,
                payload: { mediaId: number; episodeNumber: number; mediaTitle?: string },
                extra?: Partial<MobilePlaybackSource>,
            ) => {
                const pending = pendingInfoRef.current
                // A converted stream (#100) belongs to the debrid start that asked for it.
                const streamMode = extra?.streamKind === "hls" ? pending?.streamMode : extra?.serverStreamType ?? pending?.streamMode
                const streamPrefix = streamMode === "debrid" ? "debridstream" : "torrentstream"

                const hydrated = resolvePlaybackMetadataFromCache(
                    queryClient,
                    payload.mediaId,
                    payload.episodeNumber,
                    {
                        media: pending?.media,
                        episode: pending?.episode,
                        entryListData: pending?.entryListData,
                    },
                )
                const media = hydrated.media
                const episode = hydrated.episode
                const entryListData = hydrated.entryListData

                const source: MobilePlaybackSource = {
                    ...extra,
                    id: `${streamPrefix}-${payload.mediaId}-${payload.episodeNumber}-${Date.now()}`,
                    // Garceslab Anime (#100): a stream the server converts plays as HLS.
                    streamKind: extra?.streamKind ?? "http",
                    url: resolvedUrl,
                    mediaId: pending?.mediaId ?? payload.mediaId,
                    episodeNumber: pending?.episodeNumber ?? payload.episodeNumber,
                    media: media ?? extra?.media,
                    episode: episode ?? extra?.episode,
                    entryListData,
                    entryView: pending?.entryView,
                    nextEpisodeAction: pending?.nextEpisodeAction,
                    continuityKind: "external_player",
                }

                // The start is over: server events after this belong to the stream that plays.
                streamStarts.end()
                clearLoadingFallback()
                setIsPreparing(false)
                setPendingInfo(null)
                setStreamSessionMode(null)
                setTorrentLoadingState(null)
                setTorrentLoadingTorrentName(null)
                setDebridStreamState(null)
                setActiveStreamSession(current => updateActiveStreamSessionFromExternalPlayerPayload(
                    current,
                    pending,
                    pending?.streamMode ?? streamSessionModeRef.current ?? current?.streamMode ?? "torrent",
                    payload,
                ))
                setLoadingMessage(null)
                setError(null)

                log.info("Stream playback source resolved", {
                    id: source.id,
                    streamKind: source.streamKind,
                    mediaId: source.mediaId,
                    episodeNumber: source.episodeNumber,
                    hasMedia: !!source.media,
                    hasEpisode: !!source.episode,
                })

                // external player
                const externalPlayerTemplate = preferences.externalPlayerTemplate()
                if (externalPlayerTemplate) {
                    log.info("Opening stream in external player")
                    openExternalPlayerURL(externalPlayerTemplate, resolvedUrl).then(opened => {
                        if (opened) {
                            log.info("Successfully opened external player URL")
                            return
                        }

                        log.warning("Failed to open external player URL, falling back to internal route")
                        showInPlayer(source)
                    })
                    return
                }

                log.info("Opening internal media player")
                showInPlayer(source)
            }

            /** The open player switches to the source; otherwise the player opens on it. */
            const showInPlayer = (source: MobilePlaybackSource) => {
                const alreadyOpen = playerOpenRef.current
                setSource(source)
                setPlayerOpen(true)
                if (!alreadyOpen) router.push("/(app)/(media)/player" as never)
            }

            // Direct stream (web build): the server prepares the stream, then says where to play it.
            const handleNativePlayerEvent = (event: NativePlayerServerEvent | null) => {
                if (!event) return
                const mode = pendingInfoRef.current?.streamMode ?? streamSessionModeRef.current ?? "torrent"
                switch (event.type) {
                    case "open-and-await":
                        if (typeof event.payload === "string" && event.payload) {
                            const stepLabel = streamStartStepLabel(event.payload)
                            setDirectStreamLoadingMessage(stepLabel)
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, mode, {
                                status: "preparing",
                                message: stepLabel,
                            }))
                        }
                        return
                    case "watch": {
                        const info = event.payload
                        setDirectStreamLoadingMessage(null)
                        // Every start from this app sets the pending info, and opening or
                        // cancelling clears it: without one, this stream was cancelled while
                        // the server was still loading it, so don't open the player.
                        if (!pendingInfoRef.current) {
                            log.info("Ignoring a direct stream that was cancelled while loading", info?.id)
                            if (info?.id) terminateDirectStream(info.id, info.streamType)
                            return
                        }
                        const mediaId = info?.media?.id ?? pendingInfoRef.current?.mediaId
                        const episodeNumber = info?.episode?.episodeNumber ?? pendingInfoRef.current?.episodeNumber
                        if (!info?.streamUrl || typeof mediaId !== "number" || typeof episodeNumber !== "number") {
                            log.warning("Direct stream watch event is missing its URL, media or episode")
                            return
                        }
                        log.info("Direct stream ready", { mediaId, episodeNumber, streamType: info.streamType, mimeType: info.mimeType })
                        const url = info.streamUrl.replace("{{SERVER_URL}}", getServerBaseUrl(serverUrl))
                        openStreamInPlayer(url, { mediaId, episodeNumber, mediaTitle: info.media?.title?.userPreferred }, {
                            // A stream the server converts (#100): its HLS playlist; the id is its playback session.
                            streamKind: isHlsWatch(info) ? "hls" : "http",
                            directStreamPlaybackId: info.id,
                            // A converted stream belongs to the debrid start (its events, the kept stream).
                            serverStreamType: isHlsWatch(info) ? "debrid" : info.streamType,
                            mkvMetadata: info.mkvMetadata,
                            mimeType: info.mimeType,
                            media: info.media,
                            episode: info.episode,
                        })
                        return
                    }
                    case "abort-open":
                        // An earlier start's abort, while the new start still runs the TV's own
                        // release check (it carries no start id): not the new start's failure.
                        if (!failureEventApplies(streamStarts)) {
                            log.info("Ignoring an earlier start's abort while the new start hasn't asked the server yet", event.payload)
                            return
                        }
                        // No reason: the stream was cancelled on purpose.
                        if (event.payload) {
                            log.error("The server could not open the stream", event.payload)
                            const notFound = episodeNotFoundFailure(String(event.payload), Platform.isTV, streamStarts.current())
                            const shown = notFound ?? startErrorText(String(event.payload), GENERIC_START_ERROR_MESSAGE)
                            setError(notFound ?? `Could not start the stream: ${shown}`)
                            setStreamStartError(shown)
                        }
                        resetTorrentStreamState()
                        return
                    case "error": {
                        log.error("Direct stream error", event.payload)
                        // The server unloads a stream that failed.
                        forgetKeptStream()
                        const message = startErrorText(event.payload?.error, "The stream failed")
                        setError(message)
                        setStreamStartError(message)
                        // Debrid sends nothing after this, so the entry would keep "preparing".
                        resetTorrentStreamState()
                        toast.error(message)
                        return
                    }
                    default:
                        return
                }
            }

            const handleMessage = (message: WebsocketMessage) => {
                if (message.type === "torrentstream-state") {
                    const payload = message.payload as TorrentStreamSocketPayload | undefined
                    if (typeof payload?.state !== "string") return

                    streamSessionModeRef.current = "torrent"
                    setStreamSessionMode("torrent")
                    setDebridStreamState(null)

                    if (payload.state !== "loading") {
                        clearLoadingFallback()
                    }

                    switch (payload.state) {
                        case "loading": {
                            setIsPreparing(true)
                            setTorrentIsLoaded(false)
                            setTorrentStatus(null)

                            const next = parseTorrentStreamLoadingPayload(payload.data)
                            logStreamState("torrent", `loading:${next.state ?? "unknown"}`)
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, "torrent", {
                                status: "preparing",
                                message: getTorrentStreamLoadingLabel(next.state, next.torrentBeingLoaded),
                                torrentName: next.torrentBeingLoaded,
                            }))
                            if (!next.state) {
                                loadingFallbackTimer.current = setTimeout(() => {
                                    setTorrentLoadingState("SEARCHING_TORRENTS")
                                    setTorrentLoadingTorrentName(null)
                                }, TORRENT_STREAM_LOADING_FALLBACK_DELAY)
                                return
                            }

                            setTorrentLoadingState(next.state)
                            setTorrentLoadingTorrentName(next.torrentBeingLoaded)
                            return
                        }

                        case "loading-failed":
                            logStreamState("torrent", payload.state, true, payload.data)
                            setStreamStartError(typeof payload.data === "string" && payload.data ? payload.data : "The torrent couldn't be loaded")
                            resetTorrentStreamState()
                            return

                        case "loaded":
                            logStreamState("torrent", payload.state)
                            setIsPreparing(true)
                            setTorrentIsLoaded(true)
                            setTorrentLoadingState("SENDING_STREAM_TO_MEDIA_PLAYER")
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, "torrent", {
                                status: "ready",
                                message: "Sending stream to player...",
                            }))
                            return

                        case "started-playing":
                            logStreamState("torrent", payload.state)
                            setIsPreparing(false)
                            setTorrentIsLoaded(true)
                            setTorrentLoadingState(null)
                            setTorrentLoadingTorrentName(null)
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, "torrent", {
                                status: "playing",
                                message: "Streaming",
                            }))
                            return

                        case "status":
                            logStreamState("torrent", payload.state)
                            setTorrentIsLoaded(true)
                            setTorrentStatus((payload.data as Torrentstream_TorrentStatus | undefined) ?? null)
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, "torrent", {
                                status: "playing",
                                message: "Streaming",
                            }))
                            return

                        case "stopped": {
                            logStreamState("torrent", payload.state)
                            // Starting the next episode stops the old stream; that late
                            // "stopped" must not wipe the new start (or the new stream kept).
                            const afterOwnStart = Date.now() - pendingSinceRef.current < STOPPED_GRACE_MS
                            // Stopped elsewhere (or dropped): a stream the player left is gone.
                            if (!afterOwnStart) forgetKeptStream("torrent")
                            if (pendingInfoRef.current && afterOwnStart) return
                            resetTorrentStreamState()
                            return
                        }

                        default:
                            return
                    }
                }

                if (message.type === "debrid-stream-state") {
                    const payload = message.payload as DebridClient_StreamState | undefined
                    if (!payload?.status) return

                    clearLoadingFallback()
                    streamSessionModeRef.current = "debrid"
                    setStreamSessionMode("debrid")
                    setTorrentLoadingState(null)
                    setTorrentLoadingTorrentName(null)
                    setTorrentStatus(null)
                    setTorrentIsLoaded(false)

                    // Server ≥ 1.3.0: this device's start was stopped by its own session's end (the
                    // app's generated types, from Seanime, don't list the status yet). Not an error:
                    // whoever waits for it goes back, without a message.
                    if ((payload.status as string) === START_STOPPED_STATUS) {
                        logStreamState("debrid", payload.status)
                        if (!failureEventApplies(streamStarts)) return
                        // Sent after every ending request settled: the stop is an earlier start's.
                        if (!stoppedMayBeCurrentStart(streamStartGate)) return
                        recordQuietStop(Date.now(), streamStarts.current())
                        resetTorrentStreamState()
                        return
                    }

                    switch (payload.status) {
                        case "downloading":
                        case "started":
                        case "ready":
                            logStreamState("debrid", payload.status)
                            setIsPreparing(true)
                            // Generic step names ("Searching for a release…", "Downloading… 45%"), never the service's name.
                            const stepLabel = streamStartStepLabel(payload.message, payload.status)
                            setDebridStreamState({ ...payload, message: stepLabel })
                            setActiveStreamSession(current => updateActiveStreamSession(current, pendingInfoRef.current, "debrid", {
                                status: payload.status === "ready" ? "ready" : "preparing",
                                message: stepLabel,
                                torrentName: payload.torrentName ?? null,
                            }))
                            return

                        case "failed":
                            logStreamState("debrid", payload.status, true, payload.message)
                            // The event carries no start id: before the start in flight sent its
                            // request (the TV's release check), it is an earlier start's failure.
                            if (!failureEventApplies(streamStarts)) {
                                log.info("Ignoring an earlier start's failure while the new start hasn't asked the server yet")
                                return
                            }
                            // A server with structured errors (#19) may say whether another try can work.
                            recordStartFailure(serverErrorRetryable(payload), Date.now(), streamStarts.current())
                            // "No release of this episode": the friendly card on the TV (episode-not-found.ts),
                            // only for the start in flight that sent the request (not one cancelled meanwhile).
                            setStreamStartError(episodeNotFoundFailure(payload, Platform.isTV, streamStarts.current())
                                ?? startErrorText(payload, "The debrid stream failed"))
                            forgetKeptStream("debrid")
                            resetTorrentStreamState()
                            return

                        default:
                            return
                    }
                }

                // externalPlayerLink torrent stream URL
                if (message.type === "external-player-open-url") {
                    const payload = message.payload as ExternalPlayerOpenURLPayload
                    const linkReceivedAt = Date.now()
                    if (!payload?.url) {
                        log.warning("external-player-open-url payload is missing URL")
                        return
                    }

                    // No start in flight (cancelled, or given up after its silence): not this app's to open.
                    if (!pendingInfoRef.current) {
                        log.info("Ignoring a stream link that came with no start in flight", { mediaId: payload.mediaId, episodeNumber: payload.episodeNumber })
                        return
                    }

                    log.info("Stream playback URL received", {
                        mediaId: payload.mediaId,
                        episodeNumber: payload.episodeNumber,
                        mode: pendingInfoRef.current?.streamMode ?? streamSessionModeRef.current ?? "torrent",
                    })
                    if (typeof payload.mediaId !== "number" || typeof payload.episodeNumber !== "number") {
                        log.warning("external-player-open-url payload is missing mediaId or episodeNumber")
                        return
                    }

                    // Direct play: a debrid link (not a server URL) plays on the TV as it is.
                    const mode = pendingInfoRef.current?.streamMode ?? streamSessionModeRef.current
                    const directPlay = DIRECT_PLAY && mode === "debrid" && !payload.url.includes("/api/v1/")

                    clearCancelManualTrackingTimer()
                    // Direct play keeps the manual tracking the player starts: it is how the server follows progress.
                    if (!directPlay) {
                        cancelManualTrackingTimer.current = setTimeout(() => {
                            log.info("Cancelling manual tracking on server as it is not relevant to Tenji")
                            // The next start waits for it (start-gate.ts): it ends this TV's viewer session.
                            streamStartGate.hold(cancelManualTrackingRef.current().catch(() => undefined))
                        }, 2000)
                    }

                    const base = getServerBaseUrl(serverUrl)
                    const resolvedUrl = payload.url
                        .replace("{{SCHEME}}://{{HOST}}", base)
                        // fallback: replace individually
                        .replace("{{SCHEME}}", base.startsWith("https") ? "https" : "http")
                        .replace("{{HOST}}", base.replace(/^https?:\/\//, ""))

                    let extra: Partial<MobilePlaybackSource> | undefined
                    if (directPlay) {
                        log.info("Direct play: the TV plays the debrid link itself")
                        if (payload.torrent && typeof payload.fileId === "string") {
                            rememberResolvedDebridRelease(payload.mediaId, payload.episodeNumber, payload.torrent, payload.fileId)
                        }
                        const retry = takeDirectRetry(payload.mediaId, payload.episodeNumber)
                        if (retry) log.info("Direct play: fresh link for a retry", { attempt: retry.attempt, resumeAtSec: Math.round(retry.resumeAtSec) })
                        extra = retry
                            ? { directPlay, linkReceivedAt, directRetryAttempt: retry.attempt, resumePositionSec: retry.resumeAtSec > 0 ? retry.resumeAtSec : undefined }
                            : { directPlay, linkReceivedAt }
                        // The translated Spanish track, when the server has (or started) a translation of the file.
                        const subtitleTranslation = parseTranslationStatus(payload.subtitleTranslation)
                        if (subtitleTranslation) extra.subtitleTranslation = subtitleTranslation
                    }
                    openStreamInPlayer(resolvedUrl, { ...payload, mediaId: payload.mediaId, episodeNumber: payload.episodeNumber }, extra)
                    return
                }

                if (message.type === NATIVE_PLAYER_EVENT && Platform.OS === "web") {
                    handleNativePlayerEvent(parseNativePlayerEvent(message.payload))
                }

                // The server stopping a stream (e.g. its Stop button) closes the player it
                // knows of; the stream the player left can't be picked up again after that.
                if (message.type === VIDEOCORE_EVENT && Platform.OS === "web"
                    && (message.payload as { type?: unknown } | null)?.type === "terminate") {
                    log.info("The server ended the direct stream")
                    forgetKeptStream()
                }
            }

            const unsubscribe = subscribeWsMessage(handleMessage)
            // A new start: the earlier link's delayed cancel of manual tracking would end the new
            // start's viewer session with it, so it is dropped.
            const unsubscribeStarts = streamStarts.subscribe(() => {
                if (streamStarts.current() !== null) clearCancelManualTrackingTimer()
            })
            return () => {
                clearLoadingFallback()
                clearCancelManualTrackingTimer()
                unsubscribe()
                unsubscribeStarts()
            }
        },
        [router, serverUrl, setActiveStreamSession, setDebridStreamState, setError, setIsPreparing, setLoadingMessage, setPendingInfo, setPlayerOpen,
            setSource, setStreamSessionMode, setTorrentIsLoaded, setTorrentLoadingState, setTorrentLoadingTorrentName, setTorrentStatus])
}
