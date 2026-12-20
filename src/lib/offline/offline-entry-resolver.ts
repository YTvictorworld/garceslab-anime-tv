import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { Anime_Entry } from "@/api/generated/types"
import { getOfflineEntry } from "@/lib/offline/offline-entry-store"
import { restoreQueryData } from "@/lib/query-persistence"

// Garceslab Anime: downloads and manga are parked (src/parked/downloads, src/parked/manga), so
// the copies kept for downloaded media and the manga entry are gone from here.

function parseStoredEntryPayload<T>(payload: string | undefined): T | undefined {
    if (!payload) return undefined

    try {
        return JSON.parse(payload) as T
    }
    catch {
        return undefined
    }
}

function isValidAnimeEntry(entry: Anime_Entry | undefined, mediaId: number): entry is Anime_Entry {
    return Boolean(entry && entry.mediaId === mediaId && entry.media)
}

function getStoredAnimeEntry(mediaId: number, serverLocalEntry?: Anime_Entry): Anime_Entry | undefined {
    if (isValidAnimeEntry(serverLocalEntry, mediaId)) {
        return serverLocalEntry
    }

    const storedOfflineEntry = parseStoredEntryPayload<Anime_Entry>(getOfflineEntry("anime", mediaId)?.payload)
    if (isValidAnimeEntry(storedOfflineEntry, mediaId)) {
        return storedOfflineEntry
    }

    const persistedQueryEntry = restoreQueryData<Anime_Entry>([
        API_ENDPOINTS.ANIME_ENTRIES.GetAnimeEntry.key,
        String(mediaId),
    ])
    if (isValidAnimeEntry(persistedQueryEntry, mediaId)) {
        return persistedQueryEntry
    }

    return undefined
}

export function resolveOfflineAnimeEntry(
    mediaId: number | undefined,
    serverLocalEntry?: Anime_Entry,
): Anime_Entry | undefined {
    if (!mediaId || !Number.isFinite(mediaId)) return undefined

    return getStoredAnimeEntry(mediaId, serverLocalEntry)
}
