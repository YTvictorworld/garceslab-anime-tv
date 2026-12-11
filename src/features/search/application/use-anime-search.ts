import type { SearchParams } from "@/lib/search/search.atoms"
import type { AnimeSearchPage } from "../domain/search-anime.ts"
import { useSearchPorts } from "./ports-context.ts"
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"

export function useInfiniteAnimeSearch(params: SearchParams, enabled: boolean, options?: { keepPrevious?: boolean }) {
    const ports = useSearchPorts()
    const serverUrl = ports.serverUrl

    return useInfiniteQuery<AnimeSearchPage | undefined>({
        queryKey: ["infinite-anime-search", params, serverUrl],
        initialPageParam: 1,
        // Search as you type (TV): the last results stay up while the next query runs.
        placeholderData: options?.keepPrevious ? keepPreviousData : undefined,
        // The signal lets React Query cancel a query that a newer letter made stale.
        queryFn: ({ pageParam, signal }) => ports.listAnime(params, Number(pageParam), signal),
        getNextPageParam: (lastPage) => {
            const curr = lastPage?.Page?.pageInfo?.currentPage
            const hasNext = lastPage?.Page?.pageInfo?.hasNextPage
            return curr != null && hasNext ? curr + 1 : undefined
        },
        enabled: !!serverUrl && enabled && params.type === "anime",
    })
}
