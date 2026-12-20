// The home screen's own copies of the server's objects it shows (the generated API types stay
// out of the feature's inner layers). Each copy keeps every field the server marks as required,
// with the server's own optionality, plus the optional ones home reads, so they fit the server's
// types both ways: the server's data comes in as it is, and the same objects go to the shared TV
// cards and the stream starter, which take the server's types.
// tests/home-types.test.ts makes `npm run typecheck` check both directions.

/** A list status (AL_MediaListStatus). */
export type HomeListStatus = "CURRENT" | "PLANNING" | "COMPLETED" | "DROPPED" | "PAUSED" | "REPEATING"

/** An anime (AL_BaseAnime). */
export type HomeAnime = {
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

/** What the server knows about an episode (Anime_EpisodeMetadata). */
export type HomeEpisodeMetadata = {
    anidbId?: number
    image?: string
    airDate?: string
    length?: number
    summary?: string
    overview?: string
    isFiller?: boolean
    hasImage?: boolean
    title?: string
}

/** A library file of an episode (Anime_LocalFile): its required fields. */
export type HomeLocalFile = {
    path: string
    name: string
    locked: boolean
    ignored: boolean
    mediaId: number
}

/** An episode (Anime_Episode). */
export type HomeEpisode = {
    type: "main" | "special" | "nc"
    displayTitle: string
    episodeTitle: string
    episodeNumber: number
    aniDBEpisode?: string
    absoluteEpisodeNumber: number
    progressNumber: number
    localFile?: HomeLocalFile
    isDownloaded: boolean
    episodeMetadata?: HomeEpisodeMetadata
    isInvalid: boolean
    baseAnime?: HomeAnime
    _isNakamaEpisode: boolean
}

/** A show to continue watching: its next episode, and where it plays from (ContinueWatchingItem). */
export type HomeContinueItem = {
    episode: HomeEpisode
    sourceView: "library" | "torrentstream" | "onlinestream"
}

/** One anime of a library list (Anime_LibraryCollectionEntry), the fields home reads. */
export type HomeLibraryEntry = {
    media?: HomeAnime
    mediaId: number
    listData?: { progress?: number }
}

/** A library list (Anime_LibraryCollectionList): "Currently watching", "Planning"... */
export type HomeLibraryList = {
    type?: HomeListStatus
    status?: HomeListStatus
    entries?: Array<HomeLibraryEntry>
}

/** A list's anime, missing entries dropped. */
export function listMedia(list: HomeLibraryList): HomeAnime[] {
    return list.entries?.map(entry => entry.media).filter((media): media is HomeAnime => Boolean(media)) ?? []
}
