import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { QueryClient } from "@tanstack/react-query"

// Garceslab Anime (TV #122): what a saved position refreshes. Plain functions over
// React Query's client, so node --test can count the requests.

const HISTORY_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityWatchHistory.key
const EPISODE_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key
const BATCH_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key

/**
 * After a position was saved: the watch history is read again at once (as
 * always). The per-episode positions (one anime, and the Continue watching
 * batch) are only marked stale while the player is open, because the screens
 * under it (the webOS home and the anime page stay mounted) would otherwise ask
 * for them on every save (every 15 s and on pause), and the player decided where
 * to resume already. They are read again when the player closes
 * (refreshEpisodePositionsAfterPlayer). With the player closed (the last save
 * of an episode can answer after it), they are read again at once.
 */
export async function refreshAfterPositionSave(queryClient: QueryClient, playerOpen: boolean): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: [HISTORY_KEY] })
    const refetchType = playerOpen ? "none" : "active"
    await queryClient.invalidateQueries({ queryKey: [EPISODE_KEY], refetchType })
    await queryClient.invalidateQueries({ queryKey: [BATCH_KEY], refetchType })
}

/** When the player closes: the per-episode positions marked stale meanwhile are read again (shown screens only). */
export async function refreshEpisodePositionsAfterPlayer(queryClient: QueryClient): Promise<void> {
    await queryClient.refetchQueries({ queryKey: [EPISODE_KEY], type: "active", stale: true })
    await queryClient.refetchQueries({ queryKey: [BATCH_KEY], type: "active", stale: true })
}
