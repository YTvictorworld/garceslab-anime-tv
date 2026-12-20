// The stream start's own copies of the server's types it reads (the generated API types stay
// out of domain/): only the fields the rules use. The code that has the server's data passes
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

/** What the server's parser read from a release's name (Habari_Metadata's fields the rules read). */
export type ReleaseNameInfo = {
    audio_term?: string[]
    language?: string[]
    release_group?: string
    source?: string[]
    subtitles?: string[]
    video_resolution?: string
    video_term?: string[]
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
