import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { streamStarts } from "@/features/stream-start"
import { noteReconnect } from "@/lib/connection-epoch"
import { createReconnectTracker } from "@/lib/reconnect-resync"
import { logger } from "@/lib/utils/logger"
import { useQueryClient } from "@tanstack/react-query"
import React from "react"

const log = logger("websocket-resync")

/**
 * Refreshed when the live connection comes back (TV #121): the server status, the library and
 * Continue watching, the watch history, the open anime page and its episodes, and the home's
 * upcoming and missing episodes. Torrent searches and file lists are left alone: they are slow,
 * and the viewer asks for them.
 */
export const RESYNC_QUERY_KEYS: readonly string[] = [
    API_ENDPOINTS.STATUS.GetStatus.key,
    API_ENDPOINTS.ANIME_COLLECTION.GetLibraryCollection.key,
    API_ENDPOINTS.CONTINUITY.GetContinuityWatchHistory.key,
    API_ENDPOINTS.CONTINUITY.GetContinuityWatchHistoryItem.key,
    API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key,
    API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key,
    API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key,
    API_ENDPOINTS.ANIME.GetAnimeEpisodeCollection.key,
    API_ENDPOINTS.ANIME_ENTRIES.GetUpcomingEpisodes.key,
    API_ENDPOINTS.ANIME_ENTRIES.GetMissingEpisodes.key,
]

/**
 * After the server connection drops and comes back, reads again what the lost events would have
 * changed. `plannedReconnect` is set by the provider when it closes the socket itself to reopen
 * it (a new client id); it is read and cleared on the next connection.
 */
export function useResyncOnReconnect(connected: boolean, plannedReconnect: React.MutableRefObject<boolean>) {
    const queryClient = useQueryClient()
    const [tracker] = React.useState(() => createReconnectTracker())
    /** The timer of the re-sync held back by the minimum gap (a trailing throttle). */
    const trailingTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    /** The connection state seen last, and whether it was ever up (to tell a reconnect). */
    const lastConnection = React.useRef({ connected: false, ever: false })

    const resync = React.useCallback((reason: string) => {
        log.info(reason, { startInFlight: streamStarts.current() !== null })
        // Only the queries on screen refetch now; the others are marked stale for their next use.
        for (const queryKey of RESYNC_QUERY_KEYS) {
            void queryClient.invalidateQueries({ queryKey: [queryKey] }, { cancelRefetch: false })
        }
        if (streamStarts.current() !== null) {
            // The server has no route that says how a start is doing, so a "stream ready" sent
            // while the connection was down can't be asked for again. The start keeps waiting;
            // the server's own stall limit ends it if nothing comes.
            log.warning("A stream start was in flight while the connection was down; its events may be lost")
        }
    }, [queryClient])

    React.useEffect(() => () => {
        if (trailingTimer.current) clearTimeout(trailingTimer.current)
    }, [])

    React.useEffect(() => {
        const planned = connected && plannedReconnect.current
        if (connected) plannedReconnect.current = false
        // Every reconnect (also one the re-sync skips): what the app learned about the server
        // before it may be stale, e.g. a "no such route" answered while the server restarted.
        if (connected && !lastConnection.current.connected && lastConnection.current.ever) noteReconnect()
        lastConnection.current = { connected, ever: lastConnection.current.ever || connected }
        if (tracker.update(connected, { planned })) {
            resync("Live connection is back; refreshing what may have changed meanwhile")
            return
        }
        const dueAt = tracker.trailingResyncAt()
        if (dueAt === null || trailingTimer.current) return
        trailingTimer.current = setTimeout(() => {
            trailingTimer.current = null
            if (tracker.takeTrailingResync()) resync("Live connection came back again within the gap; refreshing once more")
        }, Math.max(0, dueAt - Date.now()))
    }, [connected, plannedReconnect, resync, tracker])
}
