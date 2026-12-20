import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Continuity_EpisodeProgress, Continuity_EpisodeProgressByMedia } from "@/api/generated/types"
import { useServerAuthToken, useServerUrl } from "@/atoms/server.atoms"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { EpisodeProgress, EpisodeProgressByMedia } from "../domain/resume-position"
import { episodeProgressBatches, isRouteMissingError } from "./episode-progress-request"

const ONE_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key
const BATCH_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key

/** The query keys to refresh when a position was saved (the watch history's keys get the same). */
export const EPISODE_PROGRESS_QUERY_KEYS = [ONE_KEY, BATCH_KEY] as const

// The server's types and the player's own must stay the same shape (npm run typecheck).
const toEpisodes = (rows: Continuity_EpisodeProgress[] | null | undefined): EpisodeProgress[] => rows ?? []

/**
 * Reads a request's answer, or null when the server is older and doesn't have
 * the route: the player then uses the watch history, as before. Errors are
 * not shown (the card or page just falls back to the watch history).
 */
async function readOrNull<T>(request: () => Promise<T | undefined>): Promise<T | null> {
    try {
        return (await request()) ?? null
    }
    catch (error) {
        if (isRouteMissingError(error)) return null
        throw error
    }
}

/**
 * The saved position of each episode of one anime (the anime page and the
 * player). Data: the list, or null when the server has no such route.
 */
export function useEpisodeProgressQuery(mediaId: number | null | undefined) {
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    return useQuery<EpisodeProgress[] | null>({
        queryKey: [ONE_KEY, mediaId],
        queryFn: ({ signal }) => readOrNull(async () => toEpisodes(await buildSeaQuery<Continuity_EpisodeProgress[]>({
            serverUrl,
            endpoint: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.endpoint.replace("{mediaId}", String(mediaId)),
            method: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.methods[0],
            authToken,
            muteError: true,
            signal,
        }))),
        enabled: !!serverUrl && !!mediaId && mediaId > 0,
        retry: (count, error) => !isRouteMissingError(error) && count < 2,
    })
}

/**
 * The saved position of each episode of several anime (Continue watching),
 * asked in groups of up to 100. Each anime's list also fills the one-anime
 * query, so the player and the anime page opened from a card have it at once.
 * Data: the lists by anime id, or null when the server has no such route.
 */
export function useEpisodeProgressBatchQuery(mediaIds: readonly number[]) {
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    const queryClient = useQueryClient()
    const batches = episodeProgressBatches(mediaIds)
    const idsKey = batches.map(batch => batch.join(",")).join(";")
    return useQuery<EpisodeProgressByMedia | null>({
        queryKey: [BATCH_KEY, idsKey],
        queryFn: async ({ signal }) => {
            const merged: EpisodeProgressByMedia = {}
            for (const batch of batches) {
                const answer = await readOrNull(() => buildSeaQuery<Continuity_EpisodeProgressByMedia>({
                    serverUrl,
                    endpoint: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.endpoint,
                    method: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.methods[0],
                    params: { mediaIds: batch.join(",") },
                    authToken,
                    muteError: true,
                    signal,
                }))
                if (answer === null) return null
                for (const id of batch) {
                    const episodes = toEpisodes(answer[id])
                    merged[id] = episodes
                    queryClient.setQueryData<EpisodeProgress[] | null>([ONE_KEY, id], episodes)
                }
            }
            return merged
        },
        enabled: !!serverUrl && batches.length > 0,
        retry: (count, error) => !isRouteMissingError(error) && count < 2,
    })
}
