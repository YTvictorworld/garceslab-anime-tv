import { useStreamStartPorts } from "../application/ports-context"
import type { StreamEntry } from "../domain/stream-types.ts"
import { activeStreamSessionAtom, directStreamLoadingMessageAtom, torrentStreamIsPreparingAtom, torrentStreamPendingInfoAtom } from "@/lib/player"
import { directRetrySelection, lastDebridStartFor, requestRelayForNextStart, startAudioTrackFor } from "@/lib/player/direct-play-mode"
import { serverConvertsForTV } from "@/lib/player/server-conversion"
import type { PlayerNextEpisodeAction } from "@/lib/player/types"
import { logger } from "@/lib/utils/logger"
import { startIsSilent } from "@/shared/utils/start-gate"
import { useAtomValue, useSetAtom } from "jotai"
import * as React from "react"
import { Text } from "react-native"
import { useTorrentStreamController } from "./hooks/use-torrent-stream-controller"

/** The next episode's stream, started from the player instead of the show page. */
export type NextStreamRequest = {
    /**
     * retry-relay: the same debrid start again, through the server.
     * retry-direct: a fresh direct link to the release and file the failed one
     * played (no auto-select), after `delayMs`.
     * retry-convert: the TV couldn't decode what the server sent; the same
     * release again through the server, converted (#100).
     */
    kind: "auto-select" | "retry-relay" | "retry-direct" | "retry-convert"
    /** Always debrid: the server no longer streams torrents from peers. */
    mode: "debrid"
    mediaId: number
    episodeNumber: number
    delayMs?: number
    /** Retries: how the episode was started, kept for the next episode. */
    nextEpisodeAction?: PlayerNextEpisodeAction
}

const log = logger("player-next-stream")

type PlayerNextStreamProps = {
    request: NextStreamRequest
    /** It can't start here: it needs the torrent picker, or the episode isn't listed. */
    onNeedsEntry: () => void
    /** The start went nowhere, or stopped before a stream came. */
    onFailed: () => void
    /** Set to what stops the stream being started (Back on the loading screen). */
    cancelRef: React.RefObject<(() => void) | null>
}

/** Nothing in flight this long after the start (no live connection, say): it didn't start. */
const START_TIMEOUT_MS = 2000

/**
 * Starts the next debrid episode with the show page's own stream
 * logic (webOS release checks, kept streams). The player
 * stays open on its loading screen; the stream's "ready" event then hands it
 * the new source.
 */
export function PlayerNextStream({ request, onNeedsEntry, onFailed, cancelRef }: PlayerNextStreamProps) {
    const { data: entry, isError } = useStreamStartPorts().useAnimeEntry(request.mediaId)

    React.useEffect(() => {
        if (isError) onNeedsEntry()
    }, [isError, onNeedsEntry])

    if (!entry) return null
    return <Starter entry={entry} request={request} onNeedsEntry={onNeedsEntry} onFailed={onFailed} cancelRef={cancelRef} />
}

function Starter({ entry, request, onNeedsEntry, onFailed, cancelRef }: PlayerNextStreamProps & { entry: StreamEntry }) {
    const torrentStream = useTorrentStreamController({ entry })
    const pendingInfo = useAtomValue(torrentStreamPendingInfoAtom)
    const isPreparing = useAtomValue(torrentStreamIsPreparingAtom)
    const inFlight = !!pendingInfo || isPreparing
    const setPendingInfo = useSetAtom(torrentStreamPendingInfoAtom)
    const [started, setStarted] = React.useState(false)
    // A direct retry waits its backoff first.
    const [waited, setWaited] = React.useState(!request.delayMs)
    React.useEffect(() => {
        if (waited) return
        const timer = setTimeout(() => setWaited(true), request.delayMs)
        return () => clearTimeout(timer)
    }, [request.delayMs, waited])
    const wasInFlight = React.useRef(false)

    React.useEffect(() => {
        cancelRef.current = torrentStream.stopCurrentStream
        return () => {
            cancelRef.current = null
        }
    }, [cancelRef, torrentStream.stopCurrentStream])

    // Once the episode list is in, as the show page does for a playback intent.
    React.useEffect(() => {
        if (started || !waited || torrentStream.isLoadingEpisodeCollection) return
        setStarted(true)
        const episode = torrentStream.episodes.find(item => item.episodeNumber === request.episodeNumber)
        if (!episode?.aniDBEpisode) {
            onNeedsEntry()
            return
        }
        torrentStream.setStreamMode(request.mode)
        if (request.kind === "retry-direct") {
            const record = lastDebridStartFor(request.mediaId, request.episodeNumber)
            const selection = directRetrySelection(record)
            if (!record || !selection) {
                log.warning("Direct retry: the release isn't known any more", { mediaId: request.mediaId, episodeNumber: request.episodeNumber })
                onFailed()
                return
            }
            // The same release and file: the server only resolves a fresh link (no auto-select).
            const result = torrentStream.startManualStream({ episode: record.episode, torrent: selection.torrent, fileId: selection.fileId }, "debrid")
            if (result.kind === "blocked") {
                onFailed()
                return
            }
            const nextEpisodeAction = request.nextEpisodeAction
            if (nextEpisodeAction) setPendingInfo(info => info && { ...info, nextEpisodeAction })
            return
        }
        if (request.kind === "retry-relay" || request.kind === "retry-convert") {
            const record = lastDebridStartFor(request.mediaId, request.episodeNumber)
            // A server with the playback decision (#100) chooses: relays the original, or converts
            // what this TV can't play; an older one relays it, as before. After the TV failed on
            // what the server sent, the server converts it whatever its table says.
            requestRelayForNextStart(serverConvertsForTV(), startAudioTrackFor(request.mediaId, request.episodeNumber), request.kind === "retry-convert")
            // The same release the direct link played, when the server named it.
            const resolved = record?.resolved
            if (record?.kind === "manual" && record.manual) torrentStream.startManualStream({ episode: record.episode, ...record.manual }, "debrid")
            else if (record && resolved) torrentStream.startManualStream({ episode: record.episode, torrent: resolved.torrent, fileId: resolved.fileId }, "debrid")
            else torrentStream.startAutoSelectedStream(episode, "debrid")
            const nextEpisodeAction = request.nextEpisodeAction
            if (nextEpisodeAction) setPendingInfo(info => info && { ...info, nextEpisodeAction })
            return
        }
        torrentStream.startAutoSelectedStream(episode, request.mode)
    }, [onFailed, onNeedsEntry, request, setPendingInfo, started, torrentStream, waited])

    // A start the server dropped without a word (cancelled on its side) would spin forever: with
    // nothing heard for START_SILENCE_MS (no step, no message), it counts as failed.
    const session = useAtomValue(activeStreamSessionAtom)
    const directMessage = useAtomValue(directStreamLoadingMessageAtom)
    const lastProgressAt = React.useRef(Date.now())
    React.useEffect(() => {
        lastProgressAt.current = Date.now()
    }, [started, session?.updatedAt, session?.message, directMessage, pendingInfo])
    React.useEffect(() => {
        if (!started) return
        const timer = setInterval(() => {
            if (!startIsSilent(lastProgressAt.current, Date.now())) return
            clearInterval(timer)
            log.warning("The stream start heard nothing from the server for too long", { mediaId: request.mediaId, episodeNumber: request.episodeNumber })
            // Stop it on the server too (it may still be running there), and forget it here.
            cancelRef.current?.()
            setPendingInfo(null)
            onFailed()
        }, 5_000)
        return () => clearInterval(timer)
    }, [cancelRef, onFailed, request.episodeNumber, request.mediaId, setPendingInfo, started])

    // A start that asks for the picker needs the show page, where the picker lives.
    React.useEffect(() => {
        if (!torrentStream.pickerOpen) return
        torrentStream.setPickerOpen(false)
        onNeedsEntry()
    }, [onNeedsEntry, torrentStream])

    React.useEffect(() => {
        if (!started) return
        if (inFlight) {
            wasInFlight.current = true
            return
        }
        // Stopped before a stream came (the player unmounts this once one does).
        if (wasInFlight.current) {
            onFailed()
            return
        }
        const timer = setTimeout(onFailed, START_TIMEOUT_MS)
        return () => clearTimeout(timer)
    }, [inFlight, onFailed, started])

    return null
}

/** What the server says it is doing, under the loading screen's title. */
export function PlayerNextStreamProgress({ fontSize }: { fontSize: number }) {
    const session = useAtomValue(activeStreamSessionAtom)
    const directMessage = useAtomValue(directStreamLoadingMessageAtom)
    const message = directMessage ?? session?.message
    const detail = session?.torrentName && session.torrentName !== "-" ? session.torrentName : null

    return (
        <>
            {message ? (
                <Text className="text-white/60 mt-3 text-center" style={{ fontSize }} accessibilityLabel={message}>
                    {message}
                </Text>
            ) : null}
            {detail ? (
                <Text className="text-white/40 mt-1 text-center" style={{ fontSize: fontSize * 0.85 }} numberOfLines={1} accessibilityLabel={detail}>
                    {detail}
                </Text>
            ) : null}
        </>
    )
}
