import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { streamStarts } from "@/lib/player/stream-start"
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

/** After the server connection drops and comes back, reads again what the lost events would have changed. */
export function useResyncOnReconnect(connected: boolean) {
    const queryClient = useQueryClient()
    const [tracker] = React.useState(createReconnectTracker)

    React.useEffect(() => {
        if (!tracker.update(connected)) return
        log.info("Live connection is back; refreshing what may have changed meanwhile", { startInFlight: streamStarts.current() !== null })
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
    }, [connected, queryClient, tracker])
}
