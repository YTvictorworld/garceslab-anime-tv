import { listStatusByMediaId, type ListEntryStatus, type RawAnimeCollection } from "../domain/list-status.ts"
import { useMyListsPorts } from "./ports-context.ts"
import { useQuery } from "@tanstack/react-query"
import * as React from "react"

/**
 * The cache key of the raw collection: the same as the My Lists screen and the
 * schedule use (useGetRawAnimeCollection, src/api/hooks/anilist.hooks.ts), so
 * the lists are asked for once and an edit that refreshes them refreshes this.
 */
export const RAW_ANIME_COLLECTION_KEY = "ANILIST-get-raw-anime-collection"

/**
 * Garceslab Anime: "is this anime in my lists?", as a mediaId -> list status
 * map of the profile's whole AniList collection. Empty until it loads, and
 * when it can't (no AniList account, an error): then nothing is labelled.
 */
export function useListStatusById(): ReadonlyMap<number, ListEntryStatus> {
    const ports = useMyListsPorts()
    const query = useQuery<RawAnimeCollection | undefined>({
        queryKey: [RAW_ANIME_COLLECTION_KEY],
        enabled: !!ports.serverUrl,
        queryFn: ({ signal }) => ports.fetchRawAnimeCollection(signal),
    })
    return React.useMemo(() => listStatusByMediaId(query.data), [query.data])
}
