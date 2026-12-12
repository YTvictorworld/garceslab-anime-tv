import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { AL_ListAnime, TitleIndex_Suggestion } from "@/api/generated/types"
import { getAnimeSearchVariables } from "@/lib/search/search.atoms"
import { logger } from "@/lib/utils/logger"
import type { SearchPorts } from "../application/ports"
import type { AnimeSearchPage, TitleIndexSuggestion } from "../domain/search-anime"

const SUGGEST_TIMEOUT_MS = 8000

const log = logger("search-pagination")

/**
 * The server's generated types -> the feature's own (domain/). Assigning them
 * is the check: if the server changes them (a new format, a renamed field),
 * `npm run typecheck` fails here, the one place to adapt.
 */
export function toAnimeSearchPage(response: AL_ListAnime | undefined): AnimeSearchPage | undefined {
    return response
}

export function toTitleIndexSuggestions(response: TitleIndex_Suggestion[] | undefined): TitleIndexSuggestion[] | undefined {
    return response
}

/**
 * Garceslab Anime: the search's ports that talk to the server, implemented
 * with POST /api/v1/anilist/list-anime and GET /api/v1/search/suggest.
 */
export function createSearchApi(serverUrl: string | null | undefined): Omit<SearchPorts, "openAnime"> {
    return {
        serverUrl,
        listAnime: async (params, page, signal) => {
            log.info(`Loading anime search page ${page}`)
            const result = await buildSeaQuery<AL_ListAnime>({
                serverUrl,
                endpoint: API_ENDPOINTS.ANILIST.AnilistListAnime.endpoint,
                method: API_ENDPOINTS.ANILIST.AnilistListAnime.methods[0],
                data: getAnimeSearchVariables(params, page),
                signal,
            })
            const count = result?.Page?.media?.length ?? 0
            const hasNext = result?.Page?.pageInfo?.hasNextPage
            log.info(`Loaded anime search page ${page}`, { count, hasNext: !!hasNext })
            return toAnimeSearchPage(result)
        },
        suggestTitles: (query, limit, signal) => buildSeaQuery<TitleIndex_Suggestion[], { q: string; limit: number }>({
            serverUrl,
            endpoint: API_ENDPOINTS.SEARCH_SUGGEST.SearchSuggest.endpoint,
            method: "GET",
            params: { q: query, limit },
            // An older server answers 404: fall back to AniList quietly.
            muteError: true,
            timeoutMs: SUGGEST_TIMEOUT_MS,
            signal,
        }).then(toTitleIndexSuggestions),
    }
}
