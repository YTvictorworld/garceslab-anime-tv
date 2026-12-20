import type { WatchHistory } from "@/features/player"
import type { HomeAnime, HomeContinueItem, HomeLibraryList } from "../domain/home-types.ts"

/** The library and Continue watching (the same object the app's library hook gives). */
export type HomeLibrary = {
    libraryCollectionList: HomeLibraryList[]
    continueWatchingList: HomeContinueItem[]
    isLoading: boolean
    refetch: () => unknown
    hasNonLocalEpisodes: boolean
}

/**
 * The trending shows: AniList's page (undefined until it answered), and the
 * request itself, so reading `isLoading` subscribes the screen to it exactly
 * as before.
 */
export type HomeTrending = {
    media: ReadonlyArray<HomeAnime | null | undefined> | undefined
    status: { readonly isLoading: boolean }
}

/**
 * What the home screen (the Anime tab) needs from outside the feature: the
 * watch history, the library with Continue watching, and AniList's trending
 * shows. src/composition/providers/home-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * Its members are hooks around the server's own hooks (the same requests,
 * keys and options as before the screen moved into the feature), in a fixed
 * object, so the screen calls the same hooks in the same order.
 */
export type HomePorts = {
    /** Where each series was left (the server's watch history). */
    useWatchHistory(): WatchHistory | undefined
    /** The library lists and Continue watching, sorted as the server's theme says. */
    useLibrary(): HomeLibrary
    /** AniList's trending shows (Discover's query without a genre: they share one result); errors stay quiet. */
    useTrendingAnime(enabled: boolean): HomeTrending
}
