import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { QueryClient } from "@tanstack/react-query"

// Garceslab Anime (TV #122): what a saved position refreshes. Plain functions over
// React Query's client, so node --test can count the requests.

const HISTORY_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityWatchHistory.key
const EPISODE_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key
const BATCH_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key

const SAVE_KEY = API_ENDPOINTS.CONTINUITY.UpdateContinuityWatchHistoryItem.key

/** The longest the refresh after the player closed waits for the player's last saves. */
export const PLAYER_CLOSE_SAVE_WAIT_MS = 10_000

/**
 * Set while the refresh after the player closed waits for the player's last
 * saves: those saves then only mark the positions stale, and the refresh reads
 * them once when they are done.
 */
let playerCloseRefreshPending = false

/**
 * After a position was saved: the watch history is read again at once (as
 * always). The per-episode positions (one anime, and the Continue watching
 * batch) are only marked stale while the player is open, because the screens
 * under it (the webOS home and the anime page stay mounted) would otherwise ask
 * for them on every save (every 15 s and on pause), and the player decided where
 * to resume already. They are read again when the player closes
 * (refreshEpisodePositionsAfterPlayer), which also covers the save the player
 * sends as it closes. A later save with the player closed reads them again at
 * once.
 */
export async function refreshAfterPositionSave(queryClient: QueryClient, playerOpen: boolean): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: [HISTORY_KEY] })
    const refetchType = playerOpen || playerCloseRefreshPending ? "none" : "active"
    await queryClient.invalidateQueries({ queryKey: [EPISODE_KEY], refetchType })
    await queryClient.invalidateQueries({ queryKey: [BATCH_KEY], refetchType })
}

/** Resolves when no position save is on its way (or after `maxMs`). */
function positionSavesSettled(queryClient: QueryClient, maxMs: number): Promise<void> {
    const saving = () => queryClient.isMutating({ mutationKey: [SAVE_KEY] }) > 0
    if (!saving()) return Promise.resolve()
    return new Promise((resolve) => {
        const done = () => {
            clearTimeout(timer)
            unsubscribe()
            resolve()
        }
        const timer = setTimeout(done, maxMs)
        const unsubscribe = queryClient.getMutationCache().subscribe(() => {
            if (!saving()) done()
        })
    })
}

/**
 * When the player closes: the per-episode positions marked stale meanwhile are
 * read again (shown screens only), once. The player saves the position as it
 * closes; reading them before that save answers and again after it sent two
 * requests for the Continue watching row on every close, so the refresh waits
 * for the saves on their way first.
 */
export async function refreshEpisodePositionsAfterPlayer(queryClient: QueryClient, maxWaitMs = PLAYER_CLOSE_SAVE_WAIT_MS): Promise<void> {
    if (playerCloseRefreshPending) return
    playerCloseRefreshPending = true
    try {
        // The player's last save is sent as its screen unmounts, around the time the player closes.
        await new Promise(resolve => setTimeout(resolve, 0))
        await positionSavesSettled(queryClient, maxWaitMs)
    }
    finally {
        playerCloseRefreshPending = false
    }
    await queryClient.refetchQueries({ queryKey: [EPISODE_KEY], type: "active", stale: true })
    await queryClient.refetchQueries({ queryKey: [BATCH_KEY], type: "active", stale: true })
}

/**
 * The server's playback progress events (its AniList progress was updated, a
 * few seconds after an episode ends): the watch history is read again, and the
 * per-episode positions are only marked stale. The app's own saves write the
 * positions and refresh them already; reading them on this event too was the
 * third Continue watching request after closing the player.
 */
export async function refreshAfterServerProgressEvent(queryClient: QueryClient): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: [HISTORY_KEY] })
    await queryClient.invalidateQueries({ queryKey: [EPISODE_KEY], refetchType: "none" })
    await queryClient.invalidateQueries({ queryKey: [BATCH_KEY], refetchType: "none" })
}
