import {
    useDiscoverCurrentSeasonAnime,
    useDiscoverMissedSequels,
    useDiscoverPastSeasonAnime,
    useDiscoverRecentlyAired,
    useDiscoverTrendingAnime,
    useDiscoverTrendingMovies,
    useDiscoverUpcomingAnime,
} from "@/components/features/discover/discover-queries"
import * as React from "react"
import type { DiscoverPorts, DiscoverShelfData } from "../application/ports.ts"
import { type DiscoverAnime, presentAnime } from "../domain/discover-anime.ts"

/** A page of the server's AniList list: its anime, missing ones dropped (as the screen did). */
function usePageShelf(query: { data?: { Page?: { media?: Array<DiscoverAnime | null | undefined> } }; isLoading: boolean; isFetching: boolean }): DiscoverShelfData {
    const pageMedia = query.data?.Page?.media
    const media = React.useMemo(() => presentAnime(pageMedia), [pageMedia])
    return { media, status: query }
}

/**
 * Discover's port, implemented with the server's AniList hooks
 * (src/components/features/discover/discover-queries.ts, shared with the
 * phone's Discover and the TV home). The server's anime type fits Discover's
 * own copy (domain/discover-anime.ts) as it is.
 */
export const discoverApi: DiscoverPorts = {
    useTrendingAnime: genres => usePageShelf(useDiscoverTrendingAnime(true, genres)),
    useCurrentSeasonAnime: () => usePageShelf(useDiscoverCurrentSeasonAnime()),
    useRecentlyAired: () => {
        const recent = useDiscoverRecentlyAired()
        return { media: recent.media, status: recent }
    },
    usePastSeasonAnime: () => usePageShelf(useDiscoverPastSeasonAnime()),
    useUpcomingAnime: () => usePageShelf(useDiscoverUpcomingAnime()),
    useTrendingMovies: () => usePageShelf(useDiscoverTrendingMovies()),
    useMissedSequels: () => {
        const missed = useDiscoverMissedSequels()
        return { media: missed.data, status: missed }
    },
}
