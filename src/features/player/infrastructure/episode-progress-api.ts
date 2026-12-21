import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Continuity_EpisodeProgress, Continuity_EpisodeProgressByMedia } from "@/api/generated/types"
import { useServerAuthToken, useServerUrl } from "@/atoms/server.atoms"
import { refreshEpisodePositionsAfterPlayer } from "@/api/hooks/continuity-refresh"
import { playerOpenAtom, torrentStreamPendingInfoAtom } from "@/lib/player/session-state"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useAtomValue } from "jotai"
import * as React from "react"
import type { EpisodeProgress, EpisodeProgressByMedia } from "../domain/resume-position"
import { EPISODE_POSITIONS_STALE_MS, episodeProgressBatches, isRouteMissingError, readEpisodeRoute } from "./episode-progress-request"

const ONE_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key
const BATCH_KEY = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key

/** The query keys to refresh when a position was saved (the watch history's keys get the same). */
export const EPISODE_PROGRESS_QUERY_KEYS = [ONE_KEY, BATCH_KEY] as const

// The server's types and the player's own must stay the same shape (npm run typecheck).
const toEpisodes = (rows: Continuity_EpisodeProgress[] | null | undefined): EpisodeProgress[] => rows ?? []

/** The one-anime request (the query below, and the prefetch when a stream start begins). */
function episodeProgressFetcher(serverUrl: string | null | undefined, authToken: string | null | undefined, mediaId: number | null | undefined) {
    return ({ signal }: { signal: AbortSignal }) => readEpisodeRoute(serverUrl, async () => toEpisodes(await buildSeaQuery<Continuity_EpisodeProgress[]>({
        serverUrl,
        endpoint: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.endpoint.replace("{mediaId}", String(mediaId)),
        method: API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.methods[0],
        authToken,
        muteError: true,
        signal,
    })))
}

const episodeProgressRetry = (count: number, error: unknown) => !isRouteMissingError(error) && count < 2

/**
 * The saved position of each episode of one anime (the anime page and the
 * player). Data: the list, or null when the server has no such route.
 */
export function useEpisodeProgressQuery(mediaId: number | null | undefined) {
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    return useQuery<EpisodeProgress[] | null>({
        queryKey: [ONE_KEY, mediaId],
        queryFn: episodeProgressFetcher(serverUrl, authToken, mediaId),
        staleTime: EPISODE_POSITIONS_STALE_MS,
        enabled: !!serverUrl && !!mediaId && mediaId > 0,
        retry: episodeProgressRetry,
    })
}

/**
 * Mounted once with the server events: when a stream start begins for an anime
 * whose positions aren't known yet (not opened from its page or Continue
 * watching), they are asked for then, so they are there when the player (and
 * direct play, which starts at the resume point) decides where to start.
 */
export function usePrefetchEpisodePositionsForStart(): void {
    const queryClient = useQueryClient()
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    const mediaId = useAtomValue(torrentStreamPendingInfoAtom)?.mediaId
    React.useEffect(() => {
        if (!serverUrl || !mediaId || mediaId <= 0) return
        if (queryClient.getQueryData([ONE_KEY, mediaId]) !== undefined) return
        void queryClient.prefetchQuery<EpisodeProgress[] | null>({
            queryKey: [ONE_KEY, mediaId],
            queryFn: episodeProgressFetcher(serverUrl, authToken, mediaId),
            staleTime: EPISODE_POSITIONS_STALE_MS,
            retry: episodeProgressRetry,
        })
    }, [authToken, mediaId, queryClient, serverUrl])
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
                const answer = await readEpisodeRoute(serverUrl, () => buildSeaQuery<Continuity_EpisodeProgressByMedia>({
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
        // Fresh for a while like one anime's: the home coming back, or the row's ids changing
        // and changing back, doesn't ask again; saves and the player closing mark them stale.
        staleTime: EPISODE_POSITIONS_STALE_MS,
        enabled: !!serverUrl && batches.length > 0,
        retry: episodeProgressRetry,
    })
}

/**
 * Mounted once with the server events: when the player closes, the per-episode
 * positions its saves marked stale are read again for the screens shown
 * (continuity-refresh.ts), once instead of on every save.
 */
export function useRefreshEpisodePositionsAfterPlayer(): void {
    const queryClient = useQueryClient()
    const playerOpen = useAtomValue(playerOpenAtom)
    const wasOpenRef = React.useRef(playerOpen)
    React.useEffect(() => {
        if (wasOpenRef.current && !playerOpen) void refreshEpisodePositionsAfterPlayer(queryClient)
        wasOpenRef.current = playerOpen
    }, [playerOpen, queryClient])
}
