import { useServerQuery } from "@/api/client/requests"
import { AnilistListManga_Variables, GetAnilistMangaCollection_Variables } from "@/api/generated/endpoint.types"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { AL_ListManga, AL_MangaCollection, AL_MediaTagMap } from "@/api/generated/types"

// Garceslab Anime: manga is parked (src/parked/manga). Only the AniList lists the phone still
// browses are left here (My Lists' manga lists, Discover's manga shelves).

export function useGetRawAnilistMangaCollection() {
    return useServerQuery<AL_MangaCollection, GetAnilistMangaCollection_Variables>({
        endpoint: API_ENDPOINTS.MANGA.GetRawAnilistMangaCollection.endpoint,
        method: API_ENDPOINTS.MANGA.GetRawAnilistMangaCollection.methods[0],
        queryKey: [API_ENDPOINTS.MANGA.GetRawAnilistMangaCollection.key],
        enabled: true,
    })
}

export function useGetRawAnilistMangaCollectionTags(enabled: boolean = true) {
    return useServerQuery<AL_MediaTagMap>({
        endpoint: API_ENDPOINTS.MANGA.GetRawAnilistMangaCollectionTags.endpoint,
        method: API_ENDPOINTS.MANGA.GetRawAnilistMangaCollectionTags.methods[0],
        queryKey: [API_ENDPOINTS.MANGA.GetRawAnilistMangaCollectionTags.key],
        enabled,
    })
}

export function useAnilistListManga(variables: AnilistListManga_Variables, enabled?: boolean) {
    return useServerQuery<AL_ListManga, AnilistListManga_Variables>({
        endpoint: API_ENDPOINTS.MANGA.AnilistListManga.endpoint,
        method: API_ENDPOINTS.MANGA.AnilistListManga.methods[0],
        queryKey: [API_ENDPOINTS.MANGA.AnilistListManga.key, variables],
        data: variables,
        enabled: enabled ?? true,
    })
}
