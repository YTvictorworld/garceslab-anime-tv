import { useGetContinuityWatchHistory } from "@/api/hooks/continuity.hooks"
import { useDiscoverTrendingAnime } from "@/components/features/discover/discover-queries"
import { useAnimeLibraryCollection } from "@/hooks/use-anime-library-collection"
import type { HomePorts, HomeTrending } from "../application/ports.ts"

/**
 * The home screen's port, implemented with the app's own hooks (the same
 * calls the screen made before it moved into the feature). The server's types
 * fit the home's own copies (domain/home-types.ts) as they are.
 */
export const homeApi: HomePorts = {
    useWatchHistory: () => useGetContinuityWatchHistory().data,
    useLibrary: () => useAnimeLibraryCollection(),
    useTrendingAnime: (enabled): HomeTrending => {
        const trending = useDiscoverTrendingAnime(enabled, undefined, { muteError: true })
        return { media: trending.data?.Page?.media, status: trending }
    },
}
