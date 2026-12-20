// The saved offline copies of anime pages are parked in Garceslab Anime (see ../README.md: only
// this part of offline mode is parked). This is the interface a future implementation has to
// meet; nothing implements it today.

/** An anime page saved on the device to open without the server. */
export type SavedOfflineEntry = {
    mediaId: number
    /** When it was saved or last refreshed (Unix milliseconds). */
    savedAt: number
    title: string
    coverImageUrl?: string
    /** The server's anime entry, as JSON. */
    payload: string
}

/** Saving anime pages for offline use (the old "save for offline" toggle). */
export interface OfflineCopies {
    save(mediaId: number, payload: string, title: string, coverImageUrl?: string): void
    remove(mediaId: number): void
    get(mediaId: number): SavedOfflineEntry | undefined
    list(): SavedOfflineEntry[]
    /** Refreshes a saved page with the server's newer answer. */
    refresh(mediaId: number, payload: string): void
    subscribe(listener: () => void): () => void
}
