import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { AL_AnimeDetailsById_Media } from "@/api/generated/types"
import type { QueryClient } from "@tanstack/react-query"
import type { SeasonsPorts } from "../application/ports"
import { type FranchiseRelations, slimFranchiseRelations } from "../domain/franchise"

const DETAILS_KEY = API_ENDPOINTS.ANILIST.GetAnilistAnimeDetails.key

/**
 * The server's generated type -> the feature's own (domain/): only the
 * relations the row uses, with their small fields. Passing the generated type
 * is the check: if the server changes it, `npm run typecheck` fails here, the
 * one place to adapt.
 */
export function toFranchiseRelations(details: AL_AnimeDetailsById_Media | undefined): FranchiseRelations | null {
    return slimFranchiseRelations(details)
}

/**
 * Garceslab Anime: the seasons row's ports that talk to the server,
 * implemented with GET /api/v1/anilist/media-details/{id} (AniList's anime
 * details, proxied and cached by the server). `queryClient` is the app's
 * React Query cache, where the anime page's Details tab keeps the full entry.
 */
export function createSeasonsApi(
    serverUrl: string | null | undefined,
    authToken: string | null | undefined,
    queryClient: Pick<QueryClient, "getQueryData">,
): SeasonsPorts {
    return {
        serverUrl,
        fetchRelations: async (id, signal) => {
            const details = await buildSeaQuery<AL_AnimeDetailsById_Media>({
                serverUrl,
                endpoint: API_ENDPOINTS.ANILIST.GetAnilistAnimeDetails.endpoint.replace("{id}", String(id)),
                method: "GET",
                authToken,
                muteError: true,
                signal,
            })
            return toFranchiseRelations(details) ?? { id, edges: [] }
        },
        relationsFromDetails: id => {
            const details = queryClient.getQueryData<AL_AnimeDetailsById_Media>([DETAILS_KEY, String(id)])
            return toFranchiseRelations(details) ?? undefined
        },
    }
}
