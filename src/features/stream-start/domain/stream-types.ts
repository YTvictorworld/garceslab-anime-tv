// The stream start's own copies of the server's objects it starts streams with (the generated
// API types stay out of the feature's inner layers). Unlike release-types.ts, which only lists
// the fields the rules read, these copies keep every field the server marks as required (and
// the optional ones the feature reads), so they fit the server's types both ways: the server's
// data can be handed in, and the same objects can be handed back to the server or to code that
// takes the server's types. tests/stream-start-port-types.test.ts makes `npm run typecheck`
// check both directions.

import type { ReleaseNameInfo } from "./release-types.ts"

/** An anime's status (AL_MediaStatus). */
export type StreamMediaStatus = "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS"

/** An anime's format (AL_MediaFormat). */
export type StreamMediaFormat = "TV" | "TV_SHORT" | "MOVIE" | "SPECIAL" | "OVA" | "ONA" | "MUSIC" | "MANGA" | "NOVEL" | "ONE_SHOT"

/** An anime (AL_BaseAnime). */
export type StreamMedia = {
    id: number
    idMal?: number
    status?: StreamMediaStatus
    format?: StreamMediaFormat
    episodes?: number
    bannerImage?: string
    title?: { english?: string; native?: string; romaji?: string; userPreferred?: string }
    coverImage?: { color?: string; extraLarge?: string; large?: string; medium?: string }
    endDate?: { day?: number; month?: number; year?: number }
}

/** What the server knows about an episode (Anime_EpisodeMetadata). */
export type StreamEpisodeMetadata = {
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

/** An episode (Anime_Episode). */
export type StreamEpisode = {
    type: "main" | "special" | "nc"
    displayTitle: string
    episodeTitle: string
    episodeNumber: number
    aniDBEpisode?: string
    absoluteEpisodeNumber: number
    progressNumber: number
    isDownloaded: boolean
    episodeMetadata?: StreamEpisodeMetadata
    isInvalid: boolean
    baseAnime?: StreamMedia
    _isNakamaEpisode: boolean
}

/** An anime's list entry (Anime_EntryListData). */
export type StreamEntryListData = {
    progress?: number
    score?: number
    repeat?: number
    startedAt?: string
    completedAt?: string
    createdAt?: number
    updatedAt?: number
}

/** What the server says about downloading an anime's episodes (Anime_EntryDownloadInfo). */
export type StreamEntryDownloadInfo = {
    canBatch: boolean
    batchAll: boolean
    hasInaccurateSchedule: boolean
    rewatch: boolean
    absoluteOffset: number
}

/** An anime's entry (Anime_Entry). */
export type StreamEntry = {
    mediaId: number
    media?: StreamMedia
    listData?: StreamEntryListData
    downloadInfo?: StreamEntryDownloadInfo
    episodes?: StreamEpisode[]
    nextEpisode?: StreamEpisode
    anidbId: number
    currentEpisodeCount: number
    _isNakamaEntry: boolean
}

/** An anime's episodes as the stream start lists them (Anime_EpisodeCollection). */
export type StreamEpisodeCollection = {
    hasMappingError: boolean
    episodes?: StreamEpisode[]
}

/** A release from a torrent search (HibikeTorrent_AnimeTorrent), as it is sent back to start it. */
export type StreamTorrent = {
    provider?: string
    name: string
    date: string
    size: number
    formattedSize: string
    seeders: number
    leechers: number
    downloadCount: number
    link: string
    downloadUrl: string
    magnetLink?: string
    infoHash?: string
    resolution?: string
    isBatch?: boolean
    episodeNumber?: number
    releaseGroup?: string
    isBestRelease: boolean
    confirmed: boolean
}

/** A search filter a torrent provider supports (HibikeTorrent_AnimeProviderSmartSearchFilter). */
export type TorrentProviderSearchFilter = "batch" | "episodeNumber" | "resolution" | "query" | "bestReleases"

/** A torrent provider extension (ExtensionRepo_AnimeTorrentProviderExtensionItem). */
export type TorrentProvider = {
    id: string
    name: string
    lang: string
    settings?: {
        canSmartSearch: boolean
        smartSearchFilters?: TorrentProviderSearchFilter[]
        supportsAdult: boolean
        type: "main" | "special"
    }
}

/** A torrent search (SearchTorrent_Variables). */
export type TorrentSearchVariables = {
    type?: string
    provider?: string
    query?: string
    episodeNumber?: number
    batch?: boolean
    media?: StreamMedia
    absoluteOffset?: number
    resolution?: string
    bestRelease?: boolean
    includeSpecialProviders?: boolean
}

/** A file the debrid service has cached (Debrid_CachedFile). */
export type DebridCachedFile = { size: number; name: string }

/** What the debrid service has cached of a release (Debrid_TorrentItemInstantAvailability). */
export type DebridInstantAvailability = { cachedFiles?: Record<string, DebridCachedFile> }

/** A torrent search's answer (Torrent_SearchData), with the fields the stream start reads. */
export type TorrentSearchData = {
    torrents?: StreamTorrent[]
    torrentMetadata?: Record<string, { distance: number; metadata?: ReleaseNameInfo }>
    debridInstantAvailability?: Record<string, DebridInstantAvailability>
    includedSpecialProviders?: string[]
}

/** Asks the debrid service which files a release has (DebridGetTorrentFilePreviews_Variables, all optional as the request hook takes them). */
export type DebridFilePreviewsVariables = {
    torrent?: StreamTorrent
    episodeNumber?: number
    media?: StreamMedia
}

/** The files of a batch release, for the server's episode history (HibikeTorrent_BatchEpisodeFiles). */
export type BatchEpisodeFiles = {
    current: number
    currentEpisodeNumber: number
    currentAniDBEpisode: string
    files?: { index: number; path: string; name: string; episodeNumber?: number }[]
}

/**
 * How the server hands the stream to the player (DebridClient_StreamPlaybackType). "browser"
 * (Garceslab Anime #100): the server decides how the device plays the file from its capability
 * profile, and converts what it can't play.
 */
export type StreamPlaybackType = "none" | "noneAndAwait" | "default" | "nativeplayer" | "externalPlayerLink" | "browser"

/** Starts a debrid stream (DebridStartStream_Variables). */
export type DebridStartVariables = {
    mediaId: number
    episodeNumber: number
    aniDBEpisode: string
    autoSelect: boolean
    torrent?: StreamTorrent
    fileId: string
    fileIndex?: number
    playbackType: StreamPlaybackType
    clientId: string
    batchEpisodeFiles?: BatchEpisodeFiles
    /** Garceslab Anime (#100): the TV's capability profile ({preset: "lg-webos", model}); older servers ignore it. */
    clientProfile?: { preset: string; model?: string; [field: string]: unknown }
    /** Garceslab Anime (#100): a "browser" start's audio track (Matroska number; absent: the file's default). */
    audioTrack?: number
    /** Garceslab Anime (#100): a "browser" start's quality and "the original stalled": with "auto", the server converts. */
    quality?: string
    originalStalled?: boolean
}

/** Stops the debrid stream (DebridCancelStream_Variables). */
export type DebridCancelVariables = { options?: { removeTorrent: boolean } }
