import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { AL_AnimeDetailsById_Media } from "@/api/generated/types"
import { useServerAuthToken, useServerUrl } from "@/atoms/server.atoms"
import {
    buildFranchise,
    FRANCHISE_LIMITS,
    type FranchiseEntry,
    type FranchiseMedia,
    type FranchiseRelations,
    planFranchiseFetches,
    slimFranchiseRelations,
} from "@/lib/anime-seasons/franchise"
import { type QueryClient, useQueries, useQueryClient } from "@tanstack/react-query"
import * as React from "react"

const RELATIONS_KEY = "anime-franchise-relations"
const DETAILS_KEY = API_ENDPOINTS.ANILIST.GetAnilistAnimeDetails.key
/** Relations rarely change; a season switch reuses what the last page fetched. */
const STALE_MS = 6 * 60 * 60 * 1000
const GC_MS = 30 * 60 * 1000
/** Entries fetched at once while walking the chain: a short trickle, not a burst. */
const CONCURRENT_FETCHES = 2

function cachedRelations(queryClient: QueryClient, id: number): FranchiseRelations | undefined {
    const slim = queryClient.getQueryData<FranchiseRelations | null>([RELATIONS_KEY, id])
    if (slim) return slim
    // The Details tab may have fetched the full entry already.
    const details = queryClient.getQueryData<AL_AnimeDetailsById_Media>([DETAILS_KEY, String(id)])
    return slimFranchiseRelations(details) ?? undefined
}

/** The plan as far as the cache already goes, so a revisited franchise shows at once. */
function planFromCache(queryClient: QueryClient, currentId: number): number[] {
    const known = new Map<number, FranchiseRelations>()
    let plan = planFranchiseFetches(currentId, known)
    for (let round = 0; round < FRANCHISE_LIMITS.maxFetches; round++) {
        let added = false
        for (const id of plan) {
            if (known.has(id)) continue
            const relations = cachedRelations(queryClient, id)
            if (relations) {
                known.set(id, relations)
                added = true
            }
        }
        if (!added) break
        plan = planFranchiseFetches(currentId, known)
    }
    return plan
}

/**
 * Garceslab Anime: the seasons row of an anime page. Walks the franchise's
 * PREQUEL/SEQUEL chain through the server's `media-details/{id}` (AniList,
 * proxied and cached by the server), starting from the open entry and two
 * entries at a time, within FRANCHISE_LIMITS. Only the relations are kept,
 * in react-query's memory cache for the session (not persisted).
 */
export function useAnimeFranchise(
    current: FranchiseMedia | undefined,
    { enabled, showAdult }: { enabled: boolean; showAdult: boolean },
): FranchiseEntry[] {
    // It reads the query cache while rendering (what is fetched, what is
    // pending), which the React Compiler would memoize away.
    "use no memo"
    const queryClient = useQueryClient()
    const serverUrl = useServerUrl()
    const authToken = useServerAuthToken()
    const currentId = current?.id ?? 0

    const [plan, setPlan] = React.useState(() => currentId ? planFromCache(queryClient, currentId) : [])
    const activePlan = plan[0] === currentId ? plan : (currentId ? [currentId] : [])

    // Only the first CONCURRENT_FETCHES entries still missing are fetched;
    // each answer re-renders and lets the next one go. A failed entry counts
    // as done: a dead end, not a retry loop.
    let pending = 0
    const queries = activePlan.map(id => {
        const state = queryClient.getQueryState([RELATIONS_KEY, id])
        const done = state?.data !== undefined || state?.status === "error"
        if (!done) pending++
        return {
            queryKey: [RELATIONS_KEY, id],
            queryFn: async ({ signal }: { signal: AbortSignal }) => {
                const cached = cachedRelations(queryClient, id)
                if (cached) return cached
                const details = await buildSeaQuery<AL_AnimeDetailsById_Media>({
                    serverUrl,
                    endpoint: API_ENDPOINTS.ANILIST.GetAnilistAnimeDetails.endpoint.replace("{id}", String(id)),
                    method: "GET",
                    authToken,
                    muteError: true,
                    signal,
                })
                return slimFranchiseRelations(details) ?? { id, edges: [] }
            },
            enabled: enabled && !!serverUrl && (done || pending <= CONCURRENT_FETCHES),
            staleTime: STALE_MS,
            gcTime: GC_MS,
            retry: 1,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
        }
    })
    const results = useQueries({ queries })

    const relationsById = new Map<number, FranchiseRelations>()
    results.forEach((result, index) => {
        if (result?.data) relationsById.set(activePlan[index], result.data)
    })
    const loadedKey = activePlan.map((id, index) => `${id}:${results[index]?.dataUpdatedAt ?? 0}`).join(",")

    const nextPlan = React.useMemo(
        () => currentId ? planFranchiseFetches(currentId, relationsById) : [],
        // relationsById is rebuilt every render; loadedKey says when it changed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [currentId, loadedKey],
    )
    const nextPlanKey = nextPlan.join(",")
    React.useEffect(() => {
        if (!enabled) return
        setPlan(previous => previous.join(",") === nextPlanKey ? previous : nextPlan)
    }, [enabled, nextPlan, nextPlanKey])

    return React.useMemo(
        () => current && relationsById.size ? buildFranchise(current, relationsById, { showAdult }) : [],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [current, loadedKey, showAdult],
    )
}
