import { useServerQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { Anime_ScheduleItem } from "@/api/generated/types"
import { useGetRawAnimeCollection } from "@/api/hooks/anilist.hooks"
import type { SchedulePorts } from "../application/ports.ts"

/** The profile's schedule (the server caches it per profile). Errors stay quiet: the screen falls back. */
function useSchedule(enabled: boolean) {
    return useServerQuery<Array<Anime_ScheduleItem>>({
        endpoint: API_ENDPOINTS.ANIME_COLLECTION.GetAnimeCollectionSchedule.endpoint,
        method: API_ENDPOINTS.ANIME_COLLECTION.GetAnimeCollectionSchedule.methods[0],
        queryKey: [API_ENDPOINTS.ANIME_COLLECTION.GetAnimeCollectionSchedule.key],
        enabled,
        muteError: true,
        retry: 1,
    })
}

/**
 * The schedule's port, implemented with the server's hooks (the request moved
 * here unchanged from the screen). The server's schedule items and collection
 * lists fit the schedule's own types (domain/schedule-days.ts) as they are.
 */
export const scheduleApi: SchedulePorts = {
    useSchedule,
    useCollectionLists: () => useGetRawAnimeCollection().data?.MediaListCollection?.lists,
}
