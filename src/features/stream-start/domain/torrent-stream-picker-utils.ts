import type { DebridFilePreview, Release, ReleaseMedia, TorrentFilePreview } from "./release-types.ts"

export type StreamFilePreview = TorrentFilePreview | DebridFilePreview

export function getFileSelectionValue(file: StreamFilePreview): string {
    return "fileId" in file ? file.fileId : String(file.index)
}

export function isSameTorrent(
    first: Pick<Release, "infoHash" | "downloadUrl" | "isBatch"> | null | undefined,
    second: Pick<Release, "infoHash" | "downloadUrl" | "isBatch"> | null | undefined,
): boolean {
    if (!first || !second) return false

    return first.infoHash === second.infoHash
        && first.downloadUrl === second.downloadUrl
}

export type TorrentConfirmAction = "none" | "pick-file" | "auto-stream" | "stream"

export function torrentConfirmAction(
    mode: "stream" | "download",
    torrent: Pick<Release, "infoHash" | "downloadUrl" | "isBatch"> | null,
    autoFile: boolean,
): TorrentConfirmAction {
    if (mode === "download") return torrent?.isBatch ? "pick-file" : "none"
    if (!torrent) return "auto-stream"
    return torrent.isBatch && !autoFile ? "pick-file" : "stream"
}

/** An anime page's entry, as "download the missing episodes" reads it (Anime_Entry's fields). */
export type MissingEpisodesEntry = {
    media?: Pick<ReleaseMedia, "episodes" | "format" | "status">
    downloadInfo?: { episodesToDownload?: readonly unknown[] }
}

export function canDownloadMissingEpisodes(entry: MissingEpisodesEntry): boolean {
    const missing = entry.downloadInfo?.episodesToDownload?.length ?? 0
    const total = entry.media?.episodes ?? 0

    return entry.media?.format !== "MOVIE"
        && entry.media?.status === "FINISHED"
        && total > 1
        && missing > 0
        && missing !== total
}
