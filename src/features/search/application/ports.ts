import type { SearchParams } from "@/lib/search/search.atoms"
import type { AnimeSearchPage, TitleIndexSuggestion } from "../domain/search-anime.ts"

/**
 * What search needs from outside the feature, as plain values and functions
 * (no React Query). src/composition/providers/search-provider.tsx puts the
 * app's implementation in the feature's context (ports-context.ts); a test
 * puts a fake one.
 */
export type SearchPorts = {
    /**
     * The server searched: part of the cache keys, so another server's results
     * aren't reused. Nothing is asked while it is empty.
     */
    serverUrl: string | null | undefined
    /** One page (from 1) of the AniList anime search for the title and filters (POST /api/v1/anilist/list-anime). */
    listAnime(params: SearchParams, page: number, signal?: AbortSignal): Promise<AnimeSearchPage | undefined>
    /** The server's title index (GET /api/v1/search/suggest); an older server without it answers nothing. */
    suggestTitles(query: string, limit: number, signal?: AbortSignal): Promise<TitleIndexSuggestion[] | undefined>
    /** Opens an anime's page (another feature: the connection lives in src/composition). */
    openAnime(mediaId: number): void
}
