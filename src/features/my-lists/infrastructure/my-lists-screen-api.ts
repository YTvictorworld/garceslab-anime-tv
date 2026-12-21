import { useGetRawAnimeCollection, useGetRawAnimeCollectionTags } from "@/api/hooks/anilist.hooks"
import { useMyAnimeFavourites } from "@/api/hooks/profiles_library.hooks"
import type { MyListsScreenPorts } from "../application/ports"

/**
 * The My Lists screen's port, implemented with the server's own hooks (the
 * same calls the screen made before it moved into the feature). The server's
 * types fit my-lists' own copies (domain/my-lists-types.ts) as they are.
 */
export const myListsScreenApi: MyListsScreenPorts = {
    useAnimeCollection: () => useGetRawAnimeCollection(),
    useCollectionTags: () => useGetRawAnimeCollectionTags(),
    useFavourites: enabled => useMyAnimeFavourites(enabled),
}
