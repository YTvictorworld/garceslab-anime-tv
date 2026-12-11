import { episodeTagFor, episodeTagsRefetchInterval, visibleEpisodeTags, type EpisodeTagKind, type EpisodeTagMap, type EpisodeTagsResponse } from "../domain/episode-tags.ts"
import { useEpisodeTagsPorts } from "./ports-context.ts"
import { useQuery } from "@tanstack/react-query"
import * as React from "react"

/**
 * Garceslab Anime: canon/filler/recap tags for an anime's episode cards, or
 * null when there is nothing to show (no data yet, an all-canon anime, an
 * older server without the endpoint, any error). Never shows an error: the
 * cards simply have no tag. While the server fetches ("pending") it asks again
 * every few seconds for about two minutes. The home screen's cards and hero,
 * the anime page and the player share one cache entry per anime.
 */
export function useEpisodeTags(mediaId: number | null | undefined): EpisodeTagMap | null {
    const ports = useEpisodeTagsPorts()
    const serverUrl = ports.serverUrl
    const query = useQuery<EpisodeTagsResponse | undefined>({
        queryKey: ["episode-tags", mediaId, serverUrl],
        enabled: !!serverUrl && !!mediaId,
        staleTime: 30 * 60 * 1000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchInterval: q => episodeTagsRefetchInterval(q.state.data, q.state.dataUpdateCount),
        queryFn: ({ signal }) => ports.fetchEpisodeTags(mediaId as number, signal),
    })
    return React.useMemo(() => visibleEpisodeTags(query.data), [query.data])
}

/**
 * One episode's tag (home cards, the hero, the player), from the same cache
 * as the anime page. Undefined when there is nothing to show.
 */
export function useEpisodeTag(mediaId: number | null | undefined, episodeNumber: number | null | undefined): EpisodeTagKind | undefined {
    const tags = useEpisodeTags(episodeNumber ? mediaId : null)
    return episodeTagFor(tags, episodeNumber)
}
