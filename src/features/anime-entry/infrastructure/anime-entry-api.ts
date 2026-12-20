import { useGetAnilistAnimeDetails } from "@/api/hooks/anilist.hooks"
import { useGetContinuityWatchHistory } from "@/api/hooks/continuity.hooks"
import type { AnimeEntryPorts } from "../application/ports"

/**
 * The anime page's port, implemented with the server's own hooks (the same
 * calls the page made before it moved into the feature). The server's types
 * fit the page's own copies (domain/anime-entry-types.ts) as they are.
 */
export const animeEntryApi: AnimeEntryPorts = {
    useWatchHistory: () => useGetContinuityWatchHistory().data,
    useAnimeDetails: mediaId => useGetAnilistAnimeDetails(mediaId),
}
