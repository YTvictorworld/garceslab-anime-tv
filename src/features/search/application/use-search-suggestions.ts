import { isSearchActive, type SearchParams } from "@/lib/search/search.atoms"
import { pickSuggestions, type SearchSuggestion } from "../domain/search-suggestions.ts"
import { useSearchPorts } from "./ports-context.ts"
import { useInfiniteAnimeSearch } from "./use-anime-search.ts"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import * as React from "react"

const SUGGESTIONS = 6

/**
 * Garceslab Anime: the titles suggested while typing (TV search keyboard).
 * The one place that decides where suggestions come from: first the server's
 * title index (GET /api/v1/search/suggest, prefix matches: "ble" finds Bleach),
 * then, when it has nothing (not downloaded yet, disabled, an older server, or
 * only filters set), the AniList anime search the results use (same query, so
 * no extra request), which matches whole words only.
 */
export function useSearchSuggestions(query: string | null, params: SearchParams): { suggestions: SearchSuggestion[]; isFetching: boolean; fromIndex: boolean } {
    const ports = useSearchPorts()
    const serverUrl = ports.serverUrl
    const searchParams = React.useMemo(() => ({ ...params, type: "anime" as const, title: query }), [params, query])
    const active = isSearchActive(searchParams)
    const search = useInfiniteAnimeSearch(searchParams, active, { keepPrevious: true })

    const index = useQuery({
        queryKey: ["search-suggest", query, serverUrl],
        enabled: !!serverUrl && !!query,
        staleTime: 10 * 60 * 1000,
        retry: false,
        // The previous letters' suggestions stay up while the next query runs.
        placeholderData: keepPreviousData,
        queryFn: ({ signal }) => ports.suggestTitles(query ?? "", SUGGESTIONS, signal),
    })

    const anilist = React.useMemo(() => (
        active ? (search.data?.pages.flatMap(page => page?.Page?.media ?? []).filter(Boolean) ?? []) : []
    ), [active, search.data?.pages])

    const { items, fromIndex } = React.useMemo(() => {
        if (!active) return { items: [], fromIndex: false }
        return pickSuggestions({
            index: query ? (index.data ?? (index.isFetching ? undefined : [])) : [],
            indexFailed: index.isError,
            anilist,
        }, SUGGESTIONS)
    }, [active, query, index.data, index.isFetching, index.isError, anilist])

    const isFetching = active && (
        (!!query && index.isFetching)
        || (!fromIndex && search.isFetching && !search.isFetchingNextPage)
    )
    return { suggestions: items, isFetching, fromIndex }
}
