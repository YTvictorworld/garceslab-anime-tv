// Downloads (episodes saved on the device to watch without a connection) are parked in
// Garceslab Anime (see ../README.md). These are the interface and types a future implementation
// has to meet; nothing implements them today.

export type DownloadStatus = "queued" | "downloading" | "paused" | "completed" | "failed"

/** One episode saved, or being saved, on the device. */
export type DownloadedEpisode = {
    mediaId: number
    /** Stable id of the episode within the anime (AniDB episode, type and number). */
    episodeId: string
    episodeNumber: number
    type: "main" | "special" | "nc"
    displayTitle: string
    status: DownloadStatus
    /** Where the file is on the server (what was downloaded). */
    serverFilePath: string
    /** Where the file is on the device once completed. */
    localFilePath?: string
    totalBytes?: number
    downloadedBytes?: number
    error?: string
}

/** When downloads may run (the old Download Settings screen). */
export type DownloadSettings = { wifiOnly: boolean; allowBackground: boolean; workerCount: number }

/** What downloading episodes to the device needs. */
export interface EpisodeDownloads {
    enqueue(mediaId: number, episodes: Array<Omit<DownloadedEpisode, "status" | "localFilePath">>): Promise<void>
    cancel(mediaId: number, episodeId: string): Promise<void>
    retry(mediaId: number, episodeId: string): Promise<void>
    remove(mediaId: number, episodeId: string): Promise<void>
    /** Resumes what was left when the app closed or lost the network. */
    resumeStalled(reason: string): Promise<void>
    list(mediaId?: number): DownloadedEpisode[]
    /** The completed file to play instead of the server's stream, if any. */
    localFileFor(mediaId: number, episodeId: string): string | undefined
    subscribe(listener: () => void): () => void
}
