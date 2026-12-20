// My lists' own copies of the server's objects its screen shows (the generated API types stay out
// of the feature's inner layers). Each copy keeps every field the server marks as required, with
// the server's own optionality, so they fit the server's types both ways: the server's lists come
// in as they are, and the same objects go to the shared TV shelf and the list filters, which take
// the server's types. tests/my-lists-types.test.ts makes `npm run typecheck` check both directions.
import type { ListStatus } from "./list-status.ts"

/** An anime (AL_BaseAnime). */
export type MyListsAnime = {
    id: number
    idMal?: number
    siteUrl?: string
    status?: "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS"
    season?: "WINTER" | "SPRING" | "SUMMER" | "FALL"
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

/** A date of a list entry (AL_..._Lists_Entries_StartedAt / CompletedAt). */
export type MyListsDate = { day?: number; month?: number; year?: number }

/** One anime of a list (AL_AnimeCollection_MediaListCollection_Lists_Entries). */
export type MyListsEntry = {
    completedAt?: MyListsDate
    createdAt?: number
    id: number
    media?: MyListsAnime
    notes?: string
    private?: boolean
    progress?: number
    repeat?: number
    score?: number
    startedAt?: MyListsDate
    status?: ListStatus
    updatedAt?: number
}

/** A list: a status list or a custom one (AL_AnimeCollection_MediaListCollection_Lists). */
export type MyListsList = {
    entries?: Array<MyListsEntry>
    isCustomList?: boolean
    name?: string
    status?: ListStatus
}

/** The profile's AniList anime collection (AL_AnimeCollection), the part the screen reads. */
export type MyListsCollection = {
    MediaListCollection?: { lists?: Array<MyListsList> }
}

/** Each anime's tags, by media id (AL_MediaTagMap). */
export type MyListsTagMap = Record<number, Array<string>>

/** A list entry's data on a card (Anime_EntryListData). */
export type MyListsEntryListData = {
    progress?: number
    score?: number
    status?: ListStatus
    repeat?: number
    startedAt?: string
    completedAt?: string
    createdAt?: number
    updatedAt?: number
}

/** One of the profile's favourites (ProfileFavourite). */
export type MyListsFavourite = {
    kind: string
    refId: number
    position: number
    createdAt: number
    media?: MyListsAnime
}
