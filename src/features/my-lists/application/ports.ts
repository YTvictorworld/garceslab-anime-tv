import type { RawAnimeCollection } from "../domain/list-status.ts"
import type { MyListsCollection, MyListsFavourite, MyListsTagMap } from "../domain/my-lists-types.ts"

/**
 * What my-lists needs from outside the feature, as plain values and functions
 * (no React Query). src/composition/providers/my-lists-provider.tsx puts the
 * server's implementation (infrastructure/) in the feature's context
 * (ports-context.ts); a test puts a fake one.
 */
export type MyListsPorts = {
    /** The connected server; nothing is asked while it is empty. */
    serverUrl: string | null | undefined
    /** The profile's whole AniList anime collection, every list (GET /api/v1/anilist/collection/raw). */
    fetchRawAnimeCollection(signal?: AbortSignal): Promise<RawAnimeCollection | undefined>
}

/**
 * What the My Lists screen needs from outside the feature: the profile's
 * AniList collection, its tags and the profile's favourites.
 * src/composition/providers/my-lists-provider.tsx puts the app's
 * implementation in the screen's context (ports-context.ts).
 *
 * Its members are hooks around the server's own hooks (the same requests,
 * keys and options as before the screen moved into the feature), in a fixed
 * object, so the screen calls the same hooks in the same order.
 */
export type MyListsScreenPorts = {
    /** The profile's whole AniList anime collection (every list). */
    useAnimeCollection(): { data?: MyListsCollection | undefined; isLoading: boolean }
    /** Each anime's tags, for the tag filter. */
    useCollectionTags(): { data?: MyListsTagMap | undefined }
    /** The profile's favourite anime (only asked when `enabled`). */
    useFavourites(enabled: boolean): { data?: MyListsFavourite[] | undefined }
}
