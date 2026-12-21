import type { DiscoverAnime } from "../domain/discover-anime.ts"

/**
 * A Discover shelf's data: its anime, and the state of the request behind it
 * (the request object itself, so reading `isLoading` or `isFetching` subscribes
 * the screen to it exactly as before).
 */
export type DiscoverShelfData = {
    /** The shelf's anime; undefined until the server answered. */
    media: DiscoverAnime[] | undefined
    status: { readonly isLoading: boolean; readonly isFetching: boolean }
}

/**
 * What Discover needs from outside the feature: the server's AniList lists.
 * src/composition/providers/discover-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * Its members are hooks around the server's own React Query hooks (the same
 * requests, keys and options as before the screen moved into the feature).
 * The implementation is a fixed object, so the screen always calls the same
 * hooks in the same order.
 */
export type DiscoverPorts = {
    /** Trending anime, optionally of some genres. */
    useTrendingAnime(genres: string[] | undefined): DiscoverShelfData
    /** The best anime of the current season. */
    useCurrentSeasonAnime(): DiscoverShelfData
    /** Anime that aired in the last two weeks. */
    useRecentlyAired(): DiscoverShelfData
    /** The best anime of the previous season. */
    usePastSeasonAnime(): DiscoverShelfData
    /** Anime coming soon. */
    useUpcomingAnime(): DiscoverShelfData
    /** Trending movies. */
    useTrendingMovies(): DiscoverShelfData
    /** Sequels of anime in the lists that weren't watched. */
    useMissedSequels(): DiscoverShelfData
}
