/**
 * The search feature's own types for what the server sends (refactor plan,
 * option (b)): infrastructure/search-api.ts translates the generated types into
 * these, so a server change fails `npm run typecheck` there.
 *
 * SearchAnime has the fields of the server's AniList anime: the results go to
 * the TV's card grid as they are, so it must be the same shape.
 */

export type SearchMediaFormat = "TV" | "TV_SHORT" | "MOVIE" | "SPECIAL" | "OVA" | "ONA" | "MUSIC" | "MANGA" | "NOVEL" | "ONE_SHOT"
export type SearchMediaSeason = "WINTER" | "SPRING" | "SUMMER" | "FALL"
export type SearchMediaStatus = "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS"
export type SearchMediaType = "ANIME" | "MANGA"

type SearchDate = { day?: number; month?: number; year?: number }

/** One anime of the AniList search (a result card, or a suggestion when the title index has none). */
export type SearchAnime = {
    id: number
    idMal?: number
    siteUrl?: string
    status?: SearchMediaStatus
    season?: SearchMediaSeason
    type?: SearchMediaType
    format?: SearchMediaFormat
    seasonYear?: number
    bannerImage?: string
    episodes?: number
    synonyms?: Array<string>
    isAdult?: boolean
    countryOfOrigin?: string
    meanScore?: number
    description?: string
    genres?: Array<string>
    duration?: number
    trailer?: { id?: string; site?: string; thumbnail?: string }
    title?: { english?: string; native?: string; romaji?: string; userPreferred?: string }
    coverImage?: { color?: string; extraLarge?: string; large?: string; medium?: string }
    startDate?: SearchDate
    endDate?: SearchDate
    nextAiringEpisode?: { airingAt: number; episode: number; timeUntilAiring: number }
}

/** One page of the AniList anime search. */
export type AnimeSearchPage = {
    Page?: {
        media?: Array<SearchAnime>
        pageInfo?: { currentPage?: number; hasNextPage?: boolean; lastPage?: number; perPage?: number; total?: number }
    }
}

/** One title of the server's title index (GET /api/v1/search/suggest): prefix matches. */
export type TitleIndexSuggestion = {
    mediaId: number
    title: string
    matched?: string
    year?: number
    format?: string
    episodes?: number
    picture?: string
    thumbnail?: string
}
