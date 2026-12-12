import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { AL_AnimeCollection } from "@/api/generated/types"
import type { MyListsPorts } from "../application/ports"
import type { RawAnimeCollection } from "../domain/list-status"

/**
 * The server's generated type -> the feature's own (domain/). Assigning it is
 * the check: if the server changes it (a new list status, a renamed field),
 * `npm run typecheck` fails here, the one place to adapt.
 */
export function toRawAnimeCollection(response: AL_AnimeCollection | undefined): RawAnimeCollection | undefined {
    return response
}

/**
 * Garceslab Anime: my-lists' ports, implemented with the server's
 * GET /api/v1/anilist/collection/raw.
 */
export function createMyListsApi(serverUrl: string | null | undefined): MyListsPorts {
    return {
        serverUrl,
        fetchRawAnimeCollection: signal => buildSeaQuery<AL_AnimeCollection>({
            serverUrl,
            endpoint: API_ENDPOINTS.ANILIST.GetRawAnimeCollection.endpoint,
            method: API_ENDPOINTS.ANILIST.GetRawAnimeCollection.methods[0],
            // Search only labels its results with it: no toast when it fails.
            muteError: true,
            signal,
        }).then(toRawAnimeCollection),
    }
}
