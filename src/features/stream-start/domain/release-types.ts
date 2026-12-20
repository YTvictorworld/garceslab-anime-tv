// The stream start's own copies of the server's types it reads (the generated API types stay
// out of domain/): the fields the rules and the picker read. The code that has the server's data passes
// it in, so `npm run typecheck` checks that both still match.

/** A release from a torrent search (the fields of HibikeTorrent_AnimeTorrent the rules read). */
export type Release = {
    name: string
    provider?: string
    size: number
    seeders: number
    link: string
    downloadUrl: string
    infoHash?: string
    resolution?: string
    isBatch?: boolean
    isBestRelease: boolean
}

/** What the server's parser read from a release's name (Habari_Metadata; all optional, as the server's). */
export type ReleaseNameInfo = {
    season_number?: string[]
    part_number?: string[]
    title?: string
    formatted_title?: string
    anime_type?: string[]
    year?: string
    audio_term?: string[]
    device_compatibility?: string[]
    episode_number?: string[]
    other_episode_number?: string[]
    episode_number_alt?: string[]
    episode_title?: string
    file_checksum?: string
    file_extension?: string
    file_name?: string
    language?: string[]
    release_group?: string
    release_information?: string[]
    release_version?: string[]
    source?: string[]
    subtitles?: string[]
    video_resolution?: string
    video_term?: string[]
    volume_number?: string[]
}

/** An anime, as the release rules read it (AL_BaseAnime's fields). */
export type ReleaseMedia = {
    status?: "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS"
    format?: string
    episodes?: number
    endDate?: { year?: number; month?: number; day?: number }
    title?: { romaji?: string; english?: string; userPreferred?: string }
}

/** One file of a torrent release (Torrentstream_FilePreview). */
export type TorrentFilePreview = {
    path: string
    displayPath: string
    displayTitle: string
    episodeNumber: number
    relativeEpisodeNumber: number
    isLikely: boolean
    index: number
}

/** One file of a debrid release (DebridClient_FilePreview): the same, with the service's file id. */
export type DebridFilePreview = TorrentFilePreview & { fileId: string }
