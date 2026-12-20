// Manga is parked in Garceslab Anime (see ../README.md). These are the interface and types a
// future implementation has to meet; nothing implements them today.

/** One chapter of a manga, from a manga source (provider extension). */
export type MangaChapter = {
    /** The provider's id for the chapter. */
    id: string
    provider: string
    title: string
    /** The chapter number as the source writes it ("12", "12.5"). */
    chapter: string
    scanlator?: string
    language?: string
}

/** The pages of one chapter: image URLs in reading order, with headers some sources need. */
export type MangaPages = {
    chapterId: string
    provider: string
    pages: Array<{ index: number; url: string; headers?: Record<string, string> }>
}

/** A manga source the server can read from. */
export type MangaSource = { id: string; name: string; lang?: string }

/** Where the reader is in a manga, saved to the list. */
export type MangaProgress = { mediaId: number; chapterNumber: number; totalChapters?: number }

/** What reading manga needs from the server. */
export interface MangaReader {
    listSources(): Promise<MangaSource[]>
    listChapters(mediaId: number, provider: string): Promise<MangaChapter[]>
    getPages(mediaId: number, provider: string, chapterId: string): Promise<MangaPages>
    saveProgress(progress: MangaProgress): Promise<void>
}

/** Reading chapters without a connection (the phone's chapter downloads). */
export interface MangaChapterDownloads {
    download(chapter: MangaChapter, mediaId: number): Promise<void>
    isDownloaded(mediaId: number, chapterId: string): boolean
    remove(mediaId: number, chapterId: string): Promise<void>
}
