import type { WatchHistory } from "@/features/player"
import type { AnimeEntryDetails } from "../domain/anime-entry-types.ts"

/**
 * What the anime page needs from outside the feature: the watch history its
 * episode bars fall back to, and AniList's page of the anime for the Details
 * tab. src/composition/providers/anime-entry-provider.tsx puts the app's
 * implementation in the feature's context (ports-context.ts).
 *
 * Its members are hooks around the server's own hooks (the same requests,
 * keys and options as before the page moved into the feature), in a fixed
 * object, so the page calls the same hooks in the same order.
 */
export type AnimeEntryPorts = {
    /** Where each series was left (the server's watch history). */
    useWatchHistory(): WatchHistory | undefined
    /** AniList's page of the anime: description, characters, relations, recommendations. */
    useAnimeDetails(mediaId: number): { data?: AnimeEntryDetails | undefined; isLoading: boolean }
}
