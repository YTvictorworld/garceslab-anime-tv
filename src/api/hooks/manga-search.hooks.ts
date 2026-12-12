import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { AL_ListManga } from "@/api/generated/types"
import { useServerUrl } from "@/atoms/server.atoms"
import { getMangaSearchVariables, SearchParams } from "@/lib/search/search.atoms"
import { logger } from "@/lib/utils/logger"
import { useInfiniteQuery } from "@tanstack/react-query"

const log = logger("search-pagination")

// The phone's manga search. The anime search moved to src/features/search.
export function useInfiniteMangaSearch(params: SearchParams, enabled: boolean) {
    const serverUrl = useServerUrl()

    return useInfiniteQuery({
        queryKey: ["infinite-manga-search", params, serverUrl],
        initialPageParam: 1,
        queryFn: async ({ pageParam }) => {
            const page = Number(pageParam)
            log.info(`Loading manga search page ${page}`)
            const result = await buildSeaQuery<AL_ListManga>({
                serverUrl,
                endpoint: API_ENDPOINTS.MANGA.AnilistListManga.endpoint,
                method: API_ENDPOINTS.MANGA.AnilistListManga.methods[0],
                data: getMangaSearchVariables(params, page),
            })
            const count = result?.Page?.media?.length ?? 0
            const hasNext = result?.Page?.pageInfo?.hasNextPage
            log.info(`Loaded manga search page ${page}`, { count, hasNext: !!hasNext })
            return result
        },
        getNextPageParam: (lastPage) => {
            const curr = lastPage?.Page?.pageInfo?.currentPage
            const hasNext = lastPage?.Page?.pageInfo?.hasNextPage
            return curr != null && hasNext ? curr + 1 : undefined
        },
        enabled: !!serverUrl && enabled && params.type === "manga",
    })
}
