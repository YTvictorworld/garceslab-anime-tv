// Discover's own copy of the server's anime (AL_BaseAnime): the generated API types stay out of
// the feature's inner layers. Every field is copied with the server's own optionality, so the
// copy fits the server's type both ways: the server's lists can be shown as they are, and the
// same objects can be handed to the shared TV cards, which take the server's type.
// tests/discover-types.test.ts makes `npm run typecheck` check both directions.

/** An anime's airing season (AL_MediaSeason). */
export type DiscoverSeason = "WINTER" | "SPRING" | "SUMMER" | "FALL"

/** An anime (AL_BaseAnime). */
export type DiscoverAnime = {
    id: number
    idMal?: number
    siteUrl?: string
    status?: "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS"
    season?: DiscoverSeason
    type?: "ANIME" | "MANGA"
    format?: "TV" | "TV_SHORT" | "MOVIE" | "SPECIAL" | "OVA" | "ONA" | "MUSIC" | "MANGA" | "NOVEL" | "ONE_SHOT"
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
    startDate?: { day?: number; month?: number; year?: number }
    endDate?: { day?: number; month?: number; year?: number }
    nextAiringEpisode?: { airingAt: number; episode: number; timeUntilAiring: number }
}

/** A Discover shelf's list in the server's page shape: missing entries are dropped. */
export function presentAnime(media: ReadonlyArray<DiscoverAnime | null | undefined> | null | undefined): DiscoverAnime[] | undefined {
    return media?.filter((item): item is DiscoverAnime => Boolean(item))
}
