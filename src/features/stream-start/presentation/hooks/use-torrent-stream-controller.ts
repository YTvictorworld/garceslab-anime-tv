import type { BatchEpisodeFiles, StreamEntry, StreamEpisode, StreamTorrent, TorrentProvider } from "../../domain/stream-types.ts"
import type { ReleaseNameInfo } from "../../domain/release-types.ts"
import { useServerStatus } from "@/atoms/server.atoms"
import { torrentSearchAcrossProvidersAtom, torrentSearchExtraProviderIdsAtom } from "@/atoms/torrent-search.atoms"
import { rememberDebridStart } from "@/lib/player/direct-play-mode"
import { profileErrorMessage } from "@/lib/profile/profile-errors"
import { endKeptStream, findKeptStream, probeKeptStream } from "@/lib/player/kept-direct-stream"
import { debridStartPlayback } from "@/lib/player/server-conversion"
import { cancelMayClear, recordStartFailure, startAnswerAction, startBlockReason, streamStarts } from "../../domain/stream-start.ts"
import { STREAM_START_STEP_LABELS } from "../../domain/stream-start-steps.ts"
import { streamStartGate } from "@/shared/utils/start-gate"
import { episodeNotFoundCard, episodeNotFoundFailure, isEpisodeSearchEmpty } from "../../domain/episode-not-found.ts"
import { useStreamStartPorts } from "../../application/ports-context"
import { serverErrorRetryable, startErrorText } from "@/shared/utils/server-errors"
import {
    activeStreamSessionAtom,
    debridStreamStateAtom,
    directStreamLoadingMessageAtom,
    streamStartErrorAtom,
    streamSessionModeAtom,
    torrentStreamIsPreparingAtom,
    torrentStreamLoadingStateAtom,
    torrentStreamPendingInfoAtom,
} from "@/lib/player"
import { logger } from "@/lib/utils/logger"
import { toast } from "@/lib/utils/toast"
import { tvBrand } from "@/lib/webos/tizen-platform"
import { useAtom } from "jotai"
import { useAtomValue, useSetAtom } from "jotai/react"
import { useFocusEffect } from "expo-router"
import * as React from "react"
import { Platform } from "react-native"
import {
    getFileSelectionValue,
    type StreamFilePreview,
    torrentConfirmAction,
} from "../../domain/torrent-stream-picker-utils.ts"
import { fileChooserProblem, fileChooserRetry } from "../../domain/file-chooser-state.ts"
import { usePlayableAutoRelease } from "./use-playable-auto-release"

const log = logger("torrent-stream")

export const NONE_PROVIDER = "none"
export const TORRENT_RESOLUTIONS = ["2160", "1080", "720", "540", "480"] as const
const TORBOX_DEBRID_PROVIDER = "torbox"

/**
 * "debrid" is the only way to stream: the server's own torrent streaming (from
 * peers) is parked. "torrent" is left only for the download modal, where it
 * means the server's torrent client, offered when no debrid service is set up.
 */
export type StreamMode = "torrent" | "debrid"
export type TorrentResolution = (typeof TORRENT_RESOLUTIONS)[number] | undefined
export type TorrentSearchMode = "smart" | "simple"
export type TorrentSheetStage = "torrents" | "files" | "providers"

/**
 * What pressing an episode (or starting a stream) did. `blocked` starts
 * nothing and says why, so a TV start card can fail at once instead of
 * waiting for a stream that never comes.
 */
export type StreamStartResult =
    | { kind: "started" }
    | { kind: "resuming" }
    | { kind: "picker" }
    | { kind: "blocked"; reason: string }

const STARTED: StreamStartResult = { kind: "started" }
const PICKER: StreamStartResult = { kind: "picker" }
/** Why a stream can't start without a debrid service (the server no longer streams torrents from peers). */
export const NO_DEBRID_SERVICE_MESSAGE = "Streaming needs a debrid service set up on the Garceslab Anime server."

type UseTorrentStreamControllerParams = {
    entry: StreamEntry
    mode?: "stream" | "download"
}

/**
 * The message of a failed stream request, for the TV start screen's card. On the TV, "no release
 * of this episode" also opens the friendly card (episode-not-found.ts).
 */
function streamErrorMessage(error: unknown, startId: number) {
    const notFound = episodeNotFoundFailure(error, Platform.isTV, startId)
    if (notFound) return notFound
    const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
    // LANES_FULL ("All 3 viewing slots are in use (…)"), PLAYBACK_BUSY: plain sentences.
    // The rate limit in plain words; an internal dump becomes a generic sentence (the raw error is logged).
    return profileErrorMessage(message) ?? startErrorText(error, "The server couldn't start the stream")
}

export function useTorrentStreamController({ entry, mode = "stream" }: UseTorrentStreamControllerParams) {
    const server = useStreamStartPorts()
    const serverStatus = useServerStatus()
    const hasDebridService = React.useMemo(
        () => !!serverStatus?.debridSettings?.enabled && !!serverStatus?.debridSettings?.provider,
        [serverStatus?.debridSettings?.enabled, serverStatus?.debridSettings?.provider],
    )
    // Debrid only; "torrent" (the download modal's torrent client) when no debrid service is set up.
    const preferredStreamMode: StreamMode = hasDebridService ? "debrid" : "torrent"
    const availableModes = React.useMemo<StreamMode[]>(() => [preferredStreamMode], [preferredStreamMode])

    const [pickerOpen, setPickerOpen] = React.useState(false)
    const [sheetStage, setSheetStage] = React.useState<TorrentSheetStage>("torrents")
    const [streamMode, setStreamModeState] = React.useState(preferredStreamMode)
    const [selectedEpisodeNumber, setSelectedEpisodeNumber] = React.useState<number | null>(null)
    const [selectedTorrent, setSelectedTorrent] = React.useState<StreamTorrent | null>(null)
    const [selectedFileId, setSelectedFileId] = React.useState<string | null>(null)
    const [selectedProviderId, setSelectedProviderId] = React.useState<string>(NONE_PROVIDER)
    const [searchAcrossProviders, setSearchAcrossProviders] = useAtom(torrentSearchAcrossProvidersAtom)
    const [extraProviderIds, setExtraProviderIds] = useAtom(torrentSearchExtraProviderIdsAtom)
    const [searchMode, setSearchMode] = React.useState<TorrentSearchMode>("smart")
    const [searchQuery, setSearchQuery] = React.useState("")
    const deferredSearchQuery = React.useDeferredValue(searchQuery)
    const [smartSearchBatch, setSmartSearchBatch] = React.useState(false)
    const [torrentResolution, setTorrentResolutionState] = React.useState<TorrentResolution>("1080")
    const [debridResolution, setDebridResolutionState] = React.useState<TorrentResolution>(
        toMobileResolution(serverStatus?.debridSettings?.streamPreferredResolution) ?? "1080",
    )
    const [bestRelease, setBestRelease] = React.useState(false)
    const [torrentAutoSelect, setTorrentAutoSelect] = React.useState(false)
    const [debridAutoSelect, setDebridAutoSelect] = React.useState(serverStatus?.debridSettings?.streamAutoSelect ?? false)
    const [autoSelectFile, setAutoSelectFile] = React.useState(true)

    const pendingStreamInfo = useAtomValue(torrentStreamPendingInfoAtom)
    const isLiveConnected = server.useLiveConnected()
    // The server says when the stream is ready over the websocket; without it the start would wait forever.
    const ensureLiveConnection = React.useCallback((): string | null => {
        if (isLiveConnected || Platform.OS !== "web") return null
        if (server.isLiveConnectionRefused(serverStatus)) {
            log.error("Cannot start a stream: the server refuses the websocket until it has a password")
            toast.error(server.liveConnectionNeedsPasswordMessage)
            return server.liveConnectionNeedsPasswordMessage
        }
        log.error("Cannot start a stream: the websocket is not connected")
        toast.error("No live connection to the Garceslab Anime server, so the stream can't start. Check the connection and try again.")
        return "No live connection to the server"
    }, [isLiveConnected, server, serverStatus])
    const isPreparingStream = useAtomValue(torrentStreamIsPreparingAtom)
    const loadingState = useAtomValue(torrentStreamLoadingStateAtom)
    const episodeSelectionLockedRef = React.useRef(false)

    const resolution = streamMode === "debrid" ? debridResolution : torrentResolution
    const autoSelect = streamMode === "debrid" ? debridAutoSelect : torrentAutoSelect

    const { data: episodeCollection, isLoading: isLoadingEpisodeCollection } = server.useEpisodeCollection(entry.mediaId)
    const { data: providerExtensions } = server.useTorrentProviders()
    const progress = entry.listData?.progress ?? 0
    const selectedDebridService = serverStatus?.debridSettings?.provider ?? ""
    const supportsIndexedDebridHistory = selectedDebridService !== TORBOX_DEBRID_PROVIDER

    React.useEffect(() => {
        setStreamModeState(current => availableModes.includes(current) ? current : preferredStreamMode)
    }, [availableModes, preferredStreamMode])

    React.useEffect(() => {
        setDebridResolutionState(toMobileResolution(serverStatus?.debridSettings?.streamPreferredResolution) ?? "1080")
    }, [serverStatus?.debridSettings?.streamPreferredResolution])

    React.useEffect(() => {
        if (episodeCollection?.hasMappingError) {
            setTorrentAutoSelect(false)
            setDebridAutoSelect(false)
            return
        }

        setDebridAutoSelect(serverStatus?.debridSettings?.streamAutoSelect ?? false)
    }, [
        episodeCollection?.hasMappingError,
        serverStatus?.debridSettings?.streamAutoSelect,
    ])

    const streamEpisodes = React.useMemo(() => episodeCollection?.episodes ?? [], [episodeCollection?.episodes])

    const defaultEpisodeNumber = React.useMemo(() => {
        const nextEpisode = streamEpisodes.find(episode => episode.progressNumber > progress)
        return nextEpisode?.episodeNumber ?? streamEpisodes[0]?.episodeNumber ?? 1
    }, [progress, streamEpisodes])

    const selectedEpisode = React.useMemo(() => {
        const targetEpisodeNumber = selectedEpisodeNumber ?? defaultEpisodeNumber
        return streamEpisodes.find(episode => episode.episodeNumber === targetEpisodeNumber) ?? null
    }, [defaultEpisodeNumber, selectedEpisodeNumber, streamEpisodes])

    const preferredProviderId = React.useMemo(() => {
        const fromSettings =
            serverStatus?.settings?.library?.autoSelectTorrentProvider ||
            serverStatus?.settings?.library?.torrentProvider ||
            ""

        if (fromSettings && providerExtensions?.some(provider => provider.id === fromSettings)) {
            return fromSettings
        }

        return providerExtensions?.[0]?.id ?? NONE_PROVIDER
    }, [providerExtensions, serverStatus?.settings?.library?.autoSelectTorrentProvider, serverStatus?.settings?.library?.torrentProvider])

    React.useEffect(() => {
        setSelectedProviderId(current => {
            if (current !== NONE_PROVIDER && providerExtensions?.some(provider => provider.id === current)) {
                return current
            }
            return preferredProviderId
        })
    }, [preferredProviderId, providerExtensions])

    const selectedProvider = React.useMemo<TorrentProvider | null>(() => {
        return providerExtensions?.find(provider => provider.id === selectedProviderId) ?? null
    }, [providerExtensions, selectedProviderId])

    React.useEffect(() => {
        setSelectedTorrent(null)
        setSelectedFileId(null)
        setSheetStage("torrents")
    }, [streamMode])

    React.useEffect(() => {
        if (!selectedProvider?.settings?.canSmartSearch && searchMode === "smart") {
            setSearchMode("simple")
        }
    }, [searchMode, selectedProvider?.settings?.canSmartSearch])

    React.useEffect(() => {
        if (!pickerOpen) return
        if (!selectedProvider?.settings?.canSmartSearch) return

        setSearchMode("smart")
    }, [pickerOpen, selectedProvider?.settings?.canSmartSearch])

    React.useEffect(() => {
        if (searchMode === "smart") {
            setSearchQuery("")
        } else if (searchMode === "simple") {
            const title = entry.media?.title?.romaji || entry.media?.title?.english || entry.media?.title?.userPreferred || ""
            // Submitting a typed query switches to simple search in the same update; keep the query
            setSearchQuery(current => current || title)
        }
    }, [searchMode, entry.media?.title?.romaji, entry.media?.title?.english, entry.media?.title?.userPreferred])

    React.useEffect(() => {
        if (bestRelease && !selectedProvider?.settings?.smartSearchFilters?.includes("bestReleases")) {
            setBestRelease(false)
        }
    }, [bestRelease, selectedProvider])

    React.useEffect(() => {
        if (smartSearchBatch && !selectedProvider?.settings?.smartSearchFilters?.includes("batch")) {
            setSmartSearchBatch(false)
        }
    }, [smartSearchBatch, selectedProvider])

    const mediaId = entry.media?.id ?? 0
    const absoluteOffset = entry.downloadInfo?.absoluteOffset ?? 0

    const activeExtraProviderIds = React.useMemo(() => {
        const validProviderIds = new Set(providerExtensions?.map(ext => ext.id) ?? [])
        return extraProviderIds.filter(
            id => id !== selectedProviderId && validProviderIds.has(id),
        )
    }, [extraProviderIds, providerExtensions, selectedProviderId])

    const searchProvider = React.useMemo(() => {
        if (selectedProviderId === NONE_PROVIDER || !selectedProviderId) return undefined
        if (!searchAcrossProviders || activeExtraProviderIds.length === 0) return selectedProviderId
        return [selectedProviderId, ...activeExtraProviderIds].join(",")
    }, [activeExtraProviderIds, searchAcrossProviders, selectedProviderId])

    const searchVariables = React.useMemo(
        () => ({
            type: searchMode,
            provider: searchProvider,
            query:
                searchMode === "simple" || selectedProvider?.settings?.smartSearchFilters?.includes("query")
                    ? deferredSearchQuery || undefined
                    : undefined,
            media: entry.media ?? undefined,
            episodeNumber: selectedEpisode?.episodeNumber ?? defaultEpisodeNumber,
            batch: searchMode === "smart" ? smartSearchBatch : false,
            resolution,
            bestRelease: bestRelease || undefined,
            absoluteOffset: absoluteOffset > 0 ? absoluteOffset : undefined,
        }),
        [absoluteOffset, bestRelease, defaultEpisodeNumber, deferredSearchQuery, entry.media, resolution, searchMode, selectedEpisode?.episodeNumber,
            selectedProvider?.settings?.smartSearchFilters, searchProvider, smartSearchBatch],
    )

    const {
        data: searchData,
        isLoading: isSearching,
        isFetching: isFetchingSearch,
        error: searchError,
        refetch: refetchSearch,
    } = server.useTorrentSearch(
        searchVariables,
        pickerOpen && sheetStage === "torrents" && !!selectedEpisode && selectedProviderId !== NONE_PROVIDER,
    )

    // TV: a search for the episode that answers with no release opens the episode-not-found card
    // ("Try again" searches again), once per answer: when a search ends, not on every render.
    const searchWasFetchingRef = React.useRef(false)
    React.useEffect(() => {
        const ended = searchWasFetchingRef.current && !isFetchingSearch
        searchWasFetchingRef.current = isFetchingSearch
        if (!ended || !Platform.isTV || mode === "download" || !pickerOpen || sheetStage !== "torrents") return
        if (!isEpisodeSearchEmpty({
            answered: searchData !== undefined,
            fetching: isFetchingSearch,
            failed: !!searchError,
            count: searchData?.torrents?.length ?? 0,
            typedQuery: searchVariables.query ?? "",
        })) return
        episodeNotFoundCard.show(() => {
            void refetchSearch()
        })
    }, [isFetchingSearch, mode, pickerOpen, refetchSearch, searchData, searchError, searchVariables.query, sheetStage])

    const torrentMetadataByInfoHash = React.useMemo<Record<string, ReleaseNameInfo | undefined>>(() => {
        const metadata = searchData?.torrentMetadata
        if (!metadata) return {}

        return Object.fromEntries(
            Object.entries(metadata).map(([infoHash, value]) => [infoHash, value?.metadata]),
        )
    }, [searchData?.torrentMetadata])

    const {
        data: debridFilePreviews,
        isLoading: isLoadingDebridFilePreviews,
        isFetching: isFetchingDebridFilePreviews,
        error: debridFilePreviewsError,
        refetch: refetchDebridFilePreviews,
    } = server.useDebridFilePreviews(
        {
            torrent: selectedTorrent ?? undefined,
            episodeNumber: selectedEpisode?.episodeNumber ?? defaultEpisodeNumber,
            media: entry.media ?? undefined,
        },
        pickerOpen && sheetStage === "files" && !!selectedTorrent && streamMode === "debrid",
    )

    // Only debrid lists a torrent's files (the torrent streaming one is parked on the server).
    const filePreviews = React.useMemo<StreamFilePreview[]>(() => {
        return streamMode === "debrid" ? (debridFilePreviews ?? []) : []
    }, [debridFilePreviews, streamMode])

    const isLoadingFilePreviews = streamMode === "debrid" && isLoadingDebridFilePreviews
    /** Why the file chooser has nothing to list (server #151): no video file, not ready yet, or an error. */
    const filePreviewsProblem = React.useMemo(() => fileChooserProblem({
        isLoading: isLoadingFilePreviews,
        previews: filePreviews,
        error: streamMode === "debrid" ? debridFilePreviewsError : null,
    }), [debridFilePreviewsError, filePreviews, isLoadingFilePreviews, streamMode])
    /** Retry pressed and the list is being asked for again (the problem stays on screen meanwhile). */
    const isRetryingFilePreviews = streamMode === "debrid" && isFetchingDebridFilePreviews && !isLoadingDebridFilePreviews
    const retryFilePreviews = React.useCallback(() => {
        if (filePreviewsProblem && fileChooserRetry(filePreviewsProblem, isRetryingFilePreviews) === "ready") void refetchDebridFilePreviews()
    }, [filePreviewsProblem, isRetryingFilePreviews, refetchDebridFilePreviews])

    const { mutate: startDebridStream, isPending: isStartingDebrid } = server.useDebridStartStream()
    const { mutate: cancelDebridStream, isPending: isStoppingDebrid } = server.useDebridCancelStream()
    const isStarting = isStartingDebrid
    const isStopping = isStoppingDebrid
    const isCurrentEntryStreamPending = pendingStreamInfo?.mediaId === entry.mediaId
    const isEpisodeSelectionLocked = isCurrentEntryStreamPending && (isStarting || isPreparingStream || loadingState !== null)
    const loadingEpisodeNumber = isEpisodeSelectionLocked
        ? (pendingStreamInfo?.episodeNumber ?? selectedEpisodeNumber)
        : null

    const [, setPendingInfo] = useAtom(torrentStreamPendingInfoAtom)
    const [, setIsPreparing] = useAtom(torrentStreamIsPreparingAtom)
    const [, setLoadingState] = useAtom(torrentStreamLoadingStateAtom)
    const [, setStreamSessionMode] = useAtom(streamSessionModeAtom)
    const [, setDebridStreamState] = useAtom(debridStreamStateAtom)
    const [, setActiveStreamSession] = useAtom(activeStreamSessionAtom)

    React.useEffect(() => {
        episodeSelectionLockedRef.current = isEpisodeSelectionLocked
    }, [isEpisodeSelectionLocked])
    const lockedByAtomsRef = React.useRef(isEpisodeSelectionLocked)
    lockedByAtomsRef.current = isEpisodeSelectionLocked

    const setDirectStreamLoadingMessage = useSetAtom(directStreamLoadingMessageAtom)
    const setStreamStartError = useSetAtom(streamStartErrorAtom)
    /** The start this controller began last; in flight while it is `streamStarts.current()`. */
    const ownStartIdRef = React.useRef<number | null>(null)
    const beginStart = React.useCallback(() => {
        // A new start keeps nothing of the earlier one's episode-not-found card (its retry, its right to open it).
        // An earlier start's failure text isn't this one's either.
        episodeNotFoundCard.forgetStart()
        setStreamStartError(null)
        const id = streamStarts.begin()
        ownStartIdRef.current = id
        return id
    }, [setStreamStartError])
    const clearPendingStreamState = React.useCallback(() => {
        streamStarts.end()
        setDirectStreamLoadingMessage(null)
        setPendingInfo(null)
        setStreamSessionMode(null)
        setIsPreparing(false)
        setLoadingState(null)
        setDebridStreamState(null)
        setActiveStreamSession(null)
    }, [setActiveStreamSession, setDebridStreamState, setDirectStreamLoadingMessage, setIsPreparing, setLoadingState, setPendingInfo, setStreamSessionMode])

    const resetPicker = React.useCallback(() => {
        setPickerOpen(false)
        setSheetStage("torrents")
        setSelectedTorrent(null)
        setSelectedFileId(null)
    }, [])

    const closePicker = React.useCallback((open: boolean) => {
        if (!open) {
            resetPicker()
            return
        }
        setPickerOpen(true)
    }, [resetPicker])

    const setStreamMode = React.useCallback((mode: StreamMode) => {
        if (!availableModes.includes(mode)) return
        setStreamModeState(mode)
    }, [availableModes])

    const setAutoSelect = React.useCallback((value: boolean) => {
        if (streamMode === "debrid") {
            setDebridAutoSelect(value)
            return
        }

        setTorrentAutoSelect(value)
    }, [streamMode])

    const setResolution = React.useCallback((value: TorrentResolution) => {
        if (streamMode === "debrid") {
            setDebridResolutionState(value)
            return
        }

        setTorrentResolutionState(value)
    }, [streamMode])


    const openKeptStream = server.useOpenKeptStream()
    const resumingRef = React.useRef(false)
    /** The TV checks the releases auto-select would pick (startPlayableAutoSelectedStream). */
    const checkingReleaseRef = React.useRef(false)
    /** Bumped when the screen goes away or another stream starts: a pending resume check is then dropped. */
    const resumeTokenRef = React.useRef(0)
    const cancelResume = React.useCallback(() => {
        resumeTokenRef.current++
        resumingRef.current = false
    }, [])
    React.useEffect(() => cancelResume, [cancelResume])
    useFocusEffect(React.useCallback(() => cancelResume, [cancelResume]))

    /** A start that can't go ahead: logged with its reason (TV debug log), nothing sent. */
    const blockedStart = React.useCallback((reason: string, context: Record<string, unknown>): StreamStartResult => {
        log.warning(`Stream not started: ${reason}`, context)
        return { kind: "blocked", reason }
    }, [])

    /**
     * A start that stopped after it was reported as started (the TV's release
     * check found the connection gone): fail it, so the card that follows it
     * says why instead of waiting.
     */
    const failStartedStream = React.useCallback((result: StreamStartResult) => {
        if (result.kind !== "blocked") return
        setStreamStartError(result.reason)
        clearPendingStreamState()
    }, [clearPendingStreamState, setStreamStartError])

    /** A start of this controller is running (not one another screen, or an old session, left behind). */
    const hasOwnStartInFlight = React.useCallback(() => {
        return ownStartIdRef.current !== null && streamStarts.isCurrent(ownStartIdRef.current)
    }, [])

    /**
     * Before a TV card starts an episode: what an earlier session left (a
     * cancelled or abandoned start, server events that came after the player
     * opened) is cleared, so it can't block this start or show its status on
     * the card. Does nothing while this controller's own start runs.
     */
    const clearStaleStartState = React.useCallback(() => {
        if (hasOwnStartInFlight()) return false
        const leftover = streamStarts.current() !== null
            || episodeSelectionLockedRef.current
            || resumingRef.current
            || checkingReleaseRef.current
        if (leftover) {
            log.info("Clearing what an earlier stream start left", {
                start: streamStarts.current(),
                locked: episodeSelectionLockedRef.current,
                resuming: resumingRef.current,
                checkingRelease: checkingReleaseRef.current,
            })
        }
        cancelResume()
        checkingReleaseRef.current = false
        episodeSelectionLockedRef.current = false
        clearPendingStreamState()
        setStreamStartError(null)
        return true
    }, [cancelResume, clearPendingStreamState, hasOwnStartInFlight, setStreamStartError])

    /**
     * webOS: the stream the player left for this episode still runs on the
     * server, so the player opens on it where it was, with nothing to
     * download again. If the server no longer serves it, `startFresh` starts
     * the episode as usual. False when no stream is kept for the episode.
     */
    const resumeKeptStream = React.useCallback((episodeNumber: number, startFresh: () => void) => {
        const kept = findKeptStream(mediaId, episodeNumber)
        if (!kept) return false
        if (resumingRef.current) return true
        log.info("Checking the stream the player left before resuming it", { mediaId, episodeNumber })
        resumingRef.current = true
        const token = ++resumeTokenRef.current
        void probeKeptStream(kept).then((probe) => {
            // The user left the screen or started something else meanwhile.
            if (token !== resumeTokenRef.current) {
                log.info("Resume check dropped: the screen went away or another start began", { mediaId, episodeNumber })
                return
            }
            resumingRef.current = false
            // The server ended the kept stream meanwhile: start the episode as usual.
            if (findKeptStream(kept.mediaId, kept.episodeNumber)?.playbackId !== kept.playbackId) {
                startFresh()
                return
            }
            if (probe === "gone") {
                log.info("The kept stream ended on the server; starting the episode again", { mediaId, episodeNumber })
                endKeptStream("forget", kept.playbackId)
                startFresh()
                return
            }
            openKeptStream(kept)
        })
        return true
    }, [mediaId, openKeptStream])

    /**
     * #120: whether the server's answer to start `startId` is still for the start in flight.
     * A late answer of a cancelled or replaced start is dropped, so it can't clear the newer
     * start's state or show an error over it; a start the server says was superseded, or whose
     * viewing session ended, ends quietly. True when the caller should handle the answer.
     */
    const handleStartAnswer = React.useCallback((startId: number, context: Record<string, unknown>, error?: unknown) => {
        const action = startAnswerAction(streamStarts, startId, error)
        if (action === "apply") return true
        if (action === "ignore") {
            log.info("Ignoring the answer of a stream start that is no longer current", { ...context, startId, current: streamStarts.current(), failed: error !== undefined })
            return false
        }
        log.info("The server ended this stream start (replaced or session ended); no error shown", { ...context, startId }, error)
        clearPendingStreamState()
        return false
    }, [clearPendingStreamState])

    /** The starts below, for "Try again" on the episode-not-found card (set once they exist). */
    const retryStartRef = React.useRef<{
        auto: (episode: StreamEpisode, mode?: StreamMode) => StreamStartResult
        manual: (params: Parameters<typeof startManualStream>[0], mode?: StreamMode) => StreamStartResult
    } | null>(null)

    const startAutoSelectedStream = React.useCallback((episode: StreamEpisode, mode: StreamMode = streamMode): StreamStartResult => {
        if (mode !== "debrid") return blockedStart(NO_DEBRID_SERVICE_MESSAGE, { mediaId, episodeNumber: episode.episodeNumber, step: "auto-select" })
        const aniDBEpisode = episode.aniDBEpisode
        const blocked = startBlockReason({ hasAniDBEpisode: !!aniDBEpisode, mediaId }) ?? ensureLiveConnection()
        if (blocked || !aniDBEpisode) return blockedStart(blocked ?? "No AniDB episode", { mediaId, episodeNumber: episode.episodeNumber, step: "auto-select" })
        // A new stream replaces the one the player left (webOS); end it first.
        cancelResume()
        endKeptStream("terminate")
        // Continues the TV's release check's start, or begins one.
        const startId = ownStartIdRef.current !== null && streamStarts.isCurrent(ownStartIdRef.current) ? ownStartIdRef.current : beginStart()
        episodeSelectionLockedRef.current = true
        log.info(`Starting ${mode} stream`, {
            mediaId,
            episodeNumber: episode.episodeNumber,
            selection: "auto",
            startId,
        })

        setPendingInfo({
            streamMode: mode,
            mediaId,
            episodeNumber: episode.episodeNumber,
            media: entry.media ?? undefined,
            episode,
            entryListData: entry.listData ?? undefined,
            entryView: "torrentstream",
            nextEpisodeAction: "debridstream-auto-select",
        })
        setActiveStreamSession(toActiveStreamSession(mode,
            entry,
            episode,
            STREAM_START_STEP_LABELS.searching))
        setStreamSessionMode(mode)
        setIsPreparing(true)
        setLoadingState(null)
        setDebridStreamState({
            status: "started",
            torrentName: "-",
            message: STREAM_START_STEP_LABELS.searching,
        })

        rememberDebridStart({ mediaId, episodeNumber: episode.episodeNumber, episode, kind: "auto-select" })
        // "Try again" on the episode-not-found card runs it again, with the TV's release check;
        // only this start may open the card, and from now on the server's failure events are its.
        episodeNotFoundCard.prepareRetry(() => {
            const again = retryStartRef.current?.auto(episode, mode)
            if (again) failStartedStream(again)
        }, startId)
        const playback = debridStartPlayback()
        // The episode just left ends its viewer session first: a start sent before that lands is
        // cancelled with it on the server (start-gate.ts).
        void streamStartGate.whenClear().then(() => {
            if (!streamStarts.isCurrent(startId)) return
            streamStarts.markRequestSent(startId)
            streamStartGate.noteStartSent()
            startDebridStream(
                {
                    mediaId,
                    episodeNumber: episode.episodeNumber,
                    aniDBEpisode,
                    autoSelect: true,
                    fileId: "",
                    ...playback,
                    clientId: server.clientId(),
                },
                {
                    onSuccess: () => {
                        if (!handleStartAnswer(startId, { mediaId, episodeNumber: episode.episodeNumber })) {
                            // Already playing (the start ended when the player opened): the picker still closes.
                            if (streamStarts.current() === null) resetPicker()
                            return
                        }
                        log.success("Debrid stream request accepted", { mediaId, episodeNumber: episode.episodeNumber })
                        setIsPreparing(true)
                        resetPicker()
                    },
                    onError: error => {
                        if (!handleStartAnswer(startId, { mediaId, episodeNumber: episode.episodeNumber }, error)) return
                        log.error("Debrid stream request failed", {
                            mediaId,
                            episodeNumber: episode.episodeNumber,
                        }, error)
                        recordStartFailure(serverErrorRetryable(error), Date.now(), startId)
                        setStreamStartError(streamErrorMessage(error, startId))
                        clearPendingStreamState()
                    },
                },
            )
        })
        return STARTED
    },
        [beginStart, blockedStart, cancelResume, clearPendingStreamState, ensureLiveConnection, entry, failStartedStream, handleStartAnswer, mediaId, resetPicker, setActiveStreamSession,
            setDebridStreamState, setIsPreparing, setLoadingState, setPendingInfo, setStreamSessionMode, startDebridStream, streamMode])

    const startManualStream = React.useCallback((params: {
        episode: StreamEpisode
        torrent: StreamTorrent
        fileId?: string
        fileIndex?: number
        batchEpisodeFiles?: BatchEpisodeFiles
    }, mode: StreamMode = streamMode): StreamStartResult => {
        if (mode !== "debrid") return blockedStart(NO_DEBRID_SERVICE_MESSAGE, { mediaId, episodeNumber: params.episode.episodeNumber, step: "manual" })
        const aniDBEpisode = params.episode.aniDBEpisode
        const blocked = startBlockReason({ hasAniDBEpisode: !!aniDBEpisode, mediaId }) ?? ensureLiveConnection()
        if (blocked || !aniDBEpisode) {
            return blockedStart(blocked ?? "No AniDB episode", { mediaId, episodeNumber: params.episode.episodeNumber, step: "manual" })
        }
        cancelResume()
        endKeptStream("terminate")
        const startId = ownStartIdRef.current !== null && streamStarts.isCurrent(ownStartIdRef.current) ? ownStartIdRef.current : beginStart()
        episodeSelectionLockedRef.current = true
        log.info(`Starting ${mode} stream`, {
            mediaId,
            episodeNumber: params.episode.episodeNumber,
            selection: "manual",
            startId,
            isBatch: !!params.torrent.isBatch,
            hasFileSelection: params.fileId !== undefined || params.fileIndex !== undefined,
        })

        setPendingInfo({
            streamMode: mode,
            mediaId,
            episodeNumber: params.episode.episodeNumber,
            media: entry.media ?? undefined,
            episode: params.episode,
            entryListData: entry.listData ?? undefined,
            entryView: "torrentstream",
            nextEpisodeAction: "debridstream-manual",
        })
        setActiveStreamSession(toActiveStreamSession(
            mode,
            entry,
            params.episode,
            params.fileId ? STREAM_START_STEP_LABELS.preparing : STREAM_START_STEP_LABELS.adding,
            params.torrent.name,
        ))
        setStreamSessionMode(mode)
        setIsPreparing(true)
        setLoadingState(null)
        setDebridStreamState({
            status: "started",
            torrentName: params.torrent.name,
            message: params.fileId ? STREAM_START_STEP_LABELS.preparing : STREAM_START_STEP_LABELS.adding,
        })

        rememberDebridStart({
            mediaId,
            episodeNumber: params.episode.episodeNumber,
            episode: params.episode,
            kind: "manual",
            manual: { torrent: params.torrent, fileId: params.fileId, fileIndex: params.fileIndex, batchEpisodeFiles: params.batchEpisodeFiles },
        })
        episodeNotFoundCard.prepareRetry(() => {
            const again = retryStartRef.current?.manual(params, mode)
            if (again) failStartedStream(again)
        }, startId)
        const playback = debridStartPlayback()
        // As above: after the viewer session of the episode just left has ended (start-gate.ts).
        void streamStartGate.whenClear().then(() => {
            if (!streamStarts.isCurrent(startId)) return
            streamStarts.markRequestSent(startId)
            streamStartGate.noteStartSent()
            startDebridStream(
                {
                    mediaId,
                    episodeNumber: params.episode.episodeNumber,
                    aniDBEpisode,
                    autoSelect: false,
                    torrent: params.torrent,
                    fileId: params.fileId ?? "",
                    fileIndex: params.fileIndex,
                    batchEpisodeFiles: params.batchEpisodeFiles,
                    ...playback,
                    clientId: server.clientId(),
                },
                {
                    onSuccess: () => {
                        if (!handleStartAnswer(startId, { mediaId, episodeNumber: params.episode.episodeNumber })) {
                            // Already playing (the start ended when the player opened): the picker still closes.
                            if (streamStarts.current() === null) resetPicker()
                            return
                        }
                        log.success("Debrid stream request accepted", {
                            mediaId,
                            episodeNumber: params.episode.episodeNumber,
                        })
                        setIsPreparing(true)
                        resetPicker()
                    },
                    onError: error => {
                        if (!handleStartAnswer(startId, { mediaId, episodeNumber: params.episode.episodeNumber }, error)) return
                        log.error("Debrid stream request failed", {
                            mediaId,
                            episodeNumber: params.episode.episodeNumber,
                        }, error)
                        recordStartFailure(serverErrorRetryable(error), Date.now(), startId)
                        setStreamStartError(streamErrorMessage(error, startId))
                        clearPendingStreamState()
                    },
                },
            )
        })
        return STARTED
    },
        [beginStart, blockedStart, cancelResume, clearPendingStreamState, ensureLiveConnection, entry, failStartedStream, handleStartAnswer, mediaId, resetPicker, setActiveStreamSession,
            setDebridStreamState, setIsPreparing, setLoadingState, setPendingInfo, setStreamSessionMode, startDebridStream, streamMode])

    // Web TVs (LG, Samsung) don't reliably play FLAC in a video and the server can't transcode
    // a stream, so a comparable release without it is started instead.
    const choosePlayableAutoRelease = usePlayableAutoRelease({ entry, serverStatus, providerExtensions, requests: server.useReleaseCheckRequests() })
    const startPlayableAutoSelectedStream = React.useCallback((episode: StreamEpisode, mode: StreamMode = streamMode): StreamStartResult => {
        if (Platform.OS !== "web" || mode !== "debrid") return startAutoSelectedStream(episode, mode)
        const blocked = startBlockReason({ checkingRelease: checkingReleaseRef.current, hasAniDBEpisode: !!episode.aniDBEpisode, mediaId })
            ?? ensureLiveConnection()
        if (blocked) return blockedStart(blocked, { mediaId, episodeNumber: episode.episodeNumber, step: "release check" })
        checkingReleaseRef.current = true
        // The id, not the "preparing" atom, says whether this start was cancelled meanwhile:
        // the check can answer before React re-renders with "preparing" set (no providers
        // loaded yet resolves at once), and a render-time copy of the atom then still says
        // false, which dropped the start without a word while the card waited.
        const startId = beginStart()
        log.info("Checking the release auto-select would pick", { mediaId, episodeNumber: episode.episodeNumber, mode, startId })
        setActiveStreamSession(toActiveStreamSession(mode, entry, episode, STREAM_START_STEP_LABELS.searching))
        setIsPreparing(true)
        void choosePlayableAutoRelease(episode.episodeNumber).then((choice) => {
            checkingReleaseRef.current = false
            if (!streamStarts.isCurrent(startId)) {
                log.info("Release check finished after its start was cancelled or replaced", { mediaId, episodeNumber: episode.episodeNumber, startId })
                return
            }
            if (!choice) {
                failStartedStream(startAutoSelectedStream(episode, mode))
                return
            }
            log.info("Starting a release without audio the TV can't play", { avoided: choice.avoided.name, instead: choice.torrent.name })
            toast.info(`Picked ${choice.torrent.releaseGroup || "another release"} instead of a release with ${choice.problem} audio, which ${tvBrand()} TVs may not play.`)
            const started = startManualStream({ episode, torrent: choice.torrent }, mode)
            failStartedStream(started)
            if (started.kind === "blocked") return
            // Still an auto-selected episode: the next one is auto-selected too.
            setPendingInfo(info => info && {
                ...info,
                nextEpisodeAction: "debridstream-auto-select",
            })
        })
        return STARTED
    }, [beginStart, blockedStart, choosePlayableAutoRelease, ensureLiveConnection, entry, failStartedStream, mediaId, setActiveStreamSession, setIsPreparing,
        setPendingInfo, startAutoSelectedStream, startManualStream, streamMode])

    React.useEffect(() => {
        retryStartRef.current = { auto: startPlayableAutoSelectedStream, manual: startManualStream }
    }, [startManualStream, startPlayableAutoSelectedStream])

    const buildBatchEpisodeFiles = React.useCallback((
        previews: StreamFilePreview[] | undefined,
        currentFileId: string,
        episode: StreamEpisode,
        mode: StreamMode = streamMode,
    ): BatchEpisodeFiles | undefined => {
        if (!previews?.length || !episode.aniDBEpisode) return undefined
        if (mode === "debrid" && !supportsIndexedDebridHistory) return undefined

        const currentFile = previews.find(file => getFileSelectionValue(file) === currentFileId)
        if (!currentFile) return undefined

        return {
            current: currentFile.index,
            currentAniDBEpisode: episode.aniDBEpisode,
            currentEpisodeNumber: episode.episodeNumber,
            files: previews.map(file => ({
                index: file.index,
                name: file.displayPath,
                path: file.path,
            })),
        }
    }, [streamMode, supportsIndexedDebridHistory])

    const openPickerForEpisode = React.useCallback((episode: StreamEpisode, stage: TorrentSheetStage = "torrents", mode: StreamMode = streamMode) => {
        setStreamMode(mode)
        setSelectedEpisodeNumber(episode.episodeNumber)
        setSelectedTorrent(null)
        setSelectedFileId(null)
        setSheetStage(stage)
        setPickerOpen(true)
    }, [setStreamMode, streamMode])

    const handleEpisodePressRef = React.useRef<(episode: StreamEpisode) => StreamStartResult>(() => PICKER)
    const handleEpisodePress = React.useCallback((episode: StreamEpisode): StreamStartResult => {
        // A start sets the lock before React renders it; one that ended without the
        // atoms ever showing it (the lock then never re-syncs) no longer counts.
        const selectionLocked = episodeSelectionLockedRef.current && (hasOwnStartInFlight() || lockedByAtomsRef.current)
        const blocked = startBlockReason({ selectionLocked, resuming: resumingRef.current })
        if (blocked) return blockedStart(blocked, { mediaId, episodeNumber: episode.episodeNumber, step: "episode press" })
        // Played again while the stream the player left still runs: pick it up.
        if (mode === "stream" && resumeKeptStream(episode.episodeNumber, () => failStartedStream(handleEpisodePressRef.current(episode)))) {
            return { kind: "resuming" }
        }

        setSelectedEpisodeNumber(episode.episodeNumber)
        const sMode = streamMode

        if (mode === "download") {
            openPickerForEpisode(episode, "torrents", sMode)
            return PICKER
        }

        if (autoSelect && !episodeCollection?.hasMappingError && episode.aniDBEpisode) {
            return startPlayableAutoSelectedStream(episode, sMode)
        }

        openPickerForEpisode(episode, "torrents", sMode)
        return PICKER
    },
        [autoSelect, blockedStart, episodeCollection?.hasMappingError, failStartedStream, hasOwnStartInFlight,
            mediaId, openPickerForEpisode, resumeKeptStream, startPlayableAutoSelectedStream, streamMode, mode])

    React.useEffect(() => {
        handleEpisodePressRef.current = handleEpisodePress
    }, [handleEpisodePress])

    const handleConfirmTorrentSelection = React.useCallback(() => {
        if (!selectedEpisode) return

        const action = torrentConfirmAction(mode, selectedTorrent, autoSelectFile)

        if (action === "auto-stream") {
            startPlayableAutoSelectedStream(selectedEpisode, streamMode)
            return
        }

        if (action === "pick-file") {
            setSelectedFileId(null)
            setSheetStage("files")
            return
        }

        if (action === "stream" && selectedTorrent) {
            startManualStream({
                episode: selectedEpisode,
                torrent: selectedTorrent,
            }, streamMode)
        }
    }, [autoSelectFile, mode, selectedEpisode, selectedTorrent, startPlayableAutoSelectedStream, startManualStream, streamMode])

    const handleConfirmFileSelection = React.useCallback(() => {
        if (!selectedEpisode || !selectedTorrent || !selectedFileId) return

        const selectedFile = filePreviews.find(file => getFileSelectionValue(file) === selectedFileId)
        if (!selectedFile) return

        startManualStream({
            episode: selectedEpisode,
            torrent: selectedTorrent,
            fileId: streamMode === "debrid" ? selectedFileId : undefined,
            fileIndex: selectedFile.index,
            batchEpisodeFiles: buildBatchEpisodeFiles(filePreviews, selectedFileId, selectedEpisode, streamMode),
        }, streamMode)
    }, [buildBatchEpisodeFiles, filePreviews, selectedEpisode, selectedFileId, selectedTorrent, startManualStream, streamMode])

    React.useEffect(() => {
        if (sheetStage !== "files" || !filePreviews?.length || !selectedEpisode || !selectedTorrent) return

        if (filePreviews.length === 1) {
            const file = filePreviews[0]
            const fileId = getFileSelectionValue(file)
            setSelectedFileId(fileId)

            if (mode === "download") return

            const timer = setTimeout(() => {
                startManualStream({
                    episode: selectedEpisode,
                    torrent: selectedTorrent,
                    fileId: streamMode === "debrid" ? fileId : undefined,
                    fileIndex: file.index,
                    batchEpisodeFiles: buildBatchEpisodeFiles(filePreviews, fileId, selectedEpisode, streamMode),
                }, streamMode)
            }, 220)

            return () => clearTimeout(timer)
        }
    }, [buildBatchEpisodeFiles, filePreviews, selectedEpisode, selectedTorrent, sheetStage, startManualStream, streamMode, mode])

    /**
     * FILE_LIST_PENDING with canStartWithoutFile: plays the chosen release without picking a file
     * (no fileId/fileIndex); the server picks the episode's file once the files are known.
     */
    const startWithoutFile = React.useCallback(() => {
        if (!selectedEpisode || !selectedTorrent) return
        if (filePreviewsProblem?.kind !== "pending" || !filePreviewsProblem.canStartWithoutFile) return
        startManualStream({ episode: selectedEpisode, torrent: selectedTorrent }, streamMode)
    }, [filePreviewsProblem, selectedEpisode, selectedTorrent, startManualStream, streamMode])

    /** The same case: the best release for the episode instead (auto-select). */
    const autoSelectInstead = React.useCallback(() => {
        if (!selectedEpisode) return
        startPlayableAutoSelectedStream(selectedEpisode, streamMode)
    }, [selectedEpisode, startPlayableAutoSelectedStream, streamMode])

    const stopCurrentStream = React.useCallback(() => {
        log.info(`Stopping ${streamMode} stream`)
        if (streamMode === "debrid") {
            const startAtCancel = streamStarts.current()
            cancelDebridStream({
                options: {
                    removeTorrent: false,
                },
            }, {
                onSuccess: () => {
                    log.success("Debrid stream stopped")
                    // #120: a start begun after the cancel was sent keeps its state.
                    if (!cancelMayClear(streamStarts, startAtCancel)) {
                        log.info("A newer stream start began after the cancel; keeping its state", { startAtCancel, current: streamStarts.current() })
                        return
                    }
                    clearPendingStreamState()
                    setSelectedTorrent(null)
                },
                onError: error => log.error("Failed to stop debrid stream", error),
            })
            return
        }

        // Nothing runs on the server without a debrid service: only this screen's state is cleared.
        clearPendingStreamState()
        setSelectedTorrent(null)
    }, [cancelDebridStream, clearPendingStreamState, streamMode])

    return {
        availableModes,
        clearPendingStreamState,
        clearStaleStartState,
        hasOwnStartInFlight,
        autoSelect,
        autoSelectFile,
        closePicker,
        hasDebridService,
        filePreviews,
        filePreviewsProblem,
        retryFilePreviews,
        isRetryingFilePreviews,
        startWithoutFile,
        autoSelectInstead,
        handleConfirmFileSelection,
        handleConfirmTorrentSelection,
        handleEpisodePress,
        isLoadingFilePreviews,
        isLoadingEpisodeCollection,
        isSearching,
        isStarting,
        isStopping,
        isEpisodeSelectionLocked,
        pickerOpen,
        loadingEpisodeNumber,
        providerExtensions: providerExtensions ?? [],
        refetchSearch,
        resolution,
        resumeKeptStream,
        searchMode,
        searchQuery,
        selectedEpisode,
        selectedEpisodeNumber,
        setSelectedEpisodeNumber,
        selectedFileId,
        selectedProvider,
        selectedProviderId,
        selectedTorrent,
        setAutoSelect,
        setAutoSelectFile,
        setBestRelease,
        setPickerOpen: closePicker,
        setResolution,
        setStreamMode,
        setSearchMode,
        setSearchQuery,
        setSelectedFileId,
        setSelectedProviderId,
        setSelectedTorrent,
        setSheetStage,
        setSmartSearchBatch,
        sheetStage,
        smartSearchBatch,
        stopCurrentStream,
        startAutoSelectedStream: startPlayableAutoSelectedStream,
        /** A given torrent (and file) at once, with no picker (the direct-play test's "Retry via server"). */
        startManualStream,
        streamMode,
        torrents: searchData?.torrents ?? [],
        torrentCache: searchData?.debridInstantAvailability,
        torrentMetadataByInfoHash,
        bestRelease,
        episodeCollection,
        episodes: streamEpisodes,
        selectedProviderSupportsSmartSearch: selectedProvider?.settings?.canSmartSearch ?? false,
        smartSearchFilters: selectedProvider?.settings?.smartSearchFilters ?? [],
        setIsPreparing,
        searchAcrossProviders,
        setSearchAcrossProviders,
        extraProviderIds,
        setExtraProviderIds,
        activeExtraProviderIds,
    }
}

function toMobileResolution(value?: string | null): TorrentResolution {
    if (!value) return undefined
    const clean = value.replace("p", "")
    if (clean === "2160" || clean === "1080" || clean === "720" || clean === "540" || clean === "480") {
        return clean as TorrentResolution
    }
    return undefined
}

function toActiveStreamSession(
    streamMode: StreamMode,
    entry: StreamEntry,
    episode: StreamEpisode,
    message: string,
    torrentName?: string | null,
) {
    const title = entry.media?.title?.userPreferred
        || entry.media?.title?.romaji
        || entry.media?.title?.english
        || `Anime #${entry.mediaId}`
    const episodeTitle = episode.episodeTitle || episode.displayTitle
    const now = Date.now()

    return {
        streamMode,
        mediaId: entry.mediaId,
        episodeNumber: episode.episodeNumber,
        title,
        subtitle: episodeTitle ? `Episode ${episode.episodeNumber} · ${episodeTitle}` : `Episode ${episode.episodeNumber}`,
        status: "preparing" as const,
        message,
        torrentName,
        startedAt: now,
        updatedAt: now,
    }
}
