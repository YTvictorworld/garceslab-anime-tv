// The anime page's own copies of the server's objects it shows (the generated API types stay out
// of the feature's inner layers). The entry, the anime and the episode keep every field the server marks as
// required, with the server's own optionality, so they fit the server's types both ways: the
// server's data comes in as it is, and the same objects go to the shared TV cards, the playback
// coordinator and the stream start, which take the server's types. The details (AniList's page of
// the anime) only come in, so they list the fields the page reads.
// tests/anime-entry-types.test.ts makes `npm run typecheck` check these directions.

/** An anime (AL_BaseAnime). */
export type AnimeEntryAnime = {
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
export type AnimeEntryEpisodeMetadata = {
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
export type AnimeEntryLocalFile = {
    path: string
    name: string
    locked: boolean
    ignored: boolean
    mediaId: number
}

/** An episode (Anime_Episode). */
export type AnimeEntryEpisode = {
    type: "main" | "special" | "nc"
    displayTitle: string
    episodeTitle: string
    episodeNumber: number
    aniDBEpisode?: string
    absoluteEpisodeNumber: number
    progressNumber: number
    localFile?: AnimeEntryLocalFile
    isDownloaded: boolean
    episodeMetadata?: AnimeEntryEpisodeMetadata
    isInvalid: boolean
    baseAnime?: AnimeEntryAnime
    _isNakamaEpisode: boolean
}

/** A list status (AL_MediaListStatus). */
export type AnimeEntryListStatus = "CURRENT" | "PLANNING" | "COMPLETED" | "DROPPED" | "PAUSED" | "REPEATING"

/** The anime's list entry (Anime_EntryListData). */
export type AnimeEntryListData = {
    progress?: number
    score?: number
    status?: AnimeEntryListStatus
    repeat?: number
    startedAt?: string
    completedAt?: string
    createdAt?: number
    updatedAt?: number
}

/** The anime's library files, as the server sums them up (Anime_EntryLibraryData). */
export type AnimeEntryLibraryData = {
    allFilesLocked: boolean
    sharedPath: string
    unwatchedCount: number
    mainFileCount: number
}

/** What the server says about downloading the anime's episodes (Anime_EntryDownloadInfo). */
export type AnimeEntryDownloadInfo = {
    episodesToDownload?: Array<{ episodeNumber: number; aniDBEpisode: string; episode?: AnimeEntryEpisode }>
    canBatch: boolean
    batchAll: boolean
    hasInaccurateSchedule: boolean
    rewatch: boolean
    absoluteOffset: number
}

/** The anime's entry: the anime, its list entry, its episodes and files (Anime_Entry). */
export type AnimeEntry = {
    mediaId: number
    media?: AnimeEntryAnime
    listData?: AnimeEntryListData
    libraryData?: AnimeEntryLibraryData
    downloadInfo?: AnimeEntryDownloadInfo
    episodes?: Array<AnimeEntryEpisode>
    nextEpisode?: AnimeEntryEpisode
    localFiles?: Array<AnimeEntryLocalFile>
    anidbId: number
    currentEpisodeCount: number
    _isNakamaEntry: boolean
    nakamaLibraryData?: { unwatchedCount: number; mainFileCount: number }
}

/** How a related anime relates to this one (AL_MediaRelation). */
export type AnimeEntryRelation =
    | "ADAPTATION" | "PREQUEL" | "SEQUEL" | "PARENT" | "SIDE_STORY" | "CHARACTER" | "SUMMARY"
    | "ALTERNATIVE" | "SPIN_OFF" | "OTHER" | "SOURCE" | "COMPILATION" | "CONTAINS"

/** A character of the anime (AL_AnimeDetailsById_Media_Characters_Edges), the fields its card reads. */
export type AnimeEntryCharacterEdge = {
    id?: number
    name?: string
    node?: { id: number; name?: { full?: string; native?: string }; image?: { large?: string } }
    role?: "MAIN" | "SUPPORTING" | "BACKGROUND"
}

/** A related anime (AL_AnimeDetailsById_Media_Relations_Edges). */
export type AnimeEntryRelationEdge = {
    node?: AnimeEntryAnime
    relationType?: AnimeEntryRelation
}

/** AniList's page of the anime (AL_AnimeDetailsById_Media), the parts the Details tab shows. */
export type AnimeEntryDetails = {
    description?: string
    characters?: { edges?: Array<AnimeEntryCharacterEdge> }
    relations?: { edges?: Array<AnimeEntryRelationEdge> }
    recommendations?: { edges?: Array<{ node?: { mediaRecommendation?: AnimeEntryAnime } }> }
}

/** A related anime with its anime, as the Details tab lists them. */
export type AnimeEntryRelatedAnime = AnimeEntryRelationEdge & { node: AnimeEntryAnime }

/** The recommended anime of the details' recommendations, missing ones dropped. */
export function recommendedAnime(edges: NonNullable<AnimeEntryDetails["recommendations"]>["edges"]): AnimeEntryAnime[] {
    return (edges ?? [])
        .map(edge => edge.node?.mediaRecommendation)
        .filter((media): media is AnimeEntryAnime => Boolean(media))
}
