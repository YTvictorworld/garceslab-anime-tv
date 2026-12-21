import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { Anime_Entry } from "@/api/generated/types"
import { restoreQueryData } from "@/lib/query-persistence"

// Garceslab Anime: downloads, manga and the saved offline copies are parked (src/parked/downloads,
// src/parked/manga, src/parked/offline): the phone's anime page falls back to the server's local
// catalog, then to the page kept in the query cache.

function isValidAnimeEntry(entry: Anime_Entry | undefined, mediaId: number): entry is Anime_Entry {
    return Boolean(entry && entry.mediaId === mediaId && entry.media)
}

function getStoredAnimeEntry(mediaId: number, serverLocalEntry?: Anime_Entry): Anime_Entry | undefined {
    if (isValidAnimeEntry(serverLocalEntry, mediaId)) {
        return serverLocalEntry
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
