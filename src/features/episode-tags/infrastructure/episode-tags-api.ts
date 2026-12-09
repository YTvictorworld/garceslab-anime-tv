import { buildSeaQuery } from "@/api/client/requests"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import type { EpisodeTags_Response } from "@/api/generated/types"
import { createRequestLimiter } from "@/shared/utils/request-limit"
import type { EpisodeTagsPorts } from "../application/ports"
import type { EpisodeTagsResponse } from "../domain/episode-tags"

const TIMEOUT_MS = 8000

/**
 * A few requests at a time at most, so a long Continue watching row doesn't
 * fire a burst of them at the server.
 */
const requestLimiter = createRequestLimiter(3)

/**
 * The server's generated type -> the feature's own (domain/). Assigning it is
 * the check: if the server changes it (a new tag kind, a renamed field),
 * `npm run typecheck` fails here, the one place to adapt.
 */
export function toEpisodeTagsResponse(response: EpisodeTags_Response | undefined): EpisodeTagsResponse | undefined {
    return response
}

/**
 * Garceslab Anime: the episode tags' ports, implemented with the server's
 * GET /api/v1/anime/episode-tags/{id}.
 */
export function createEpisodeTagsApi(serverUrl: string | null | undefined): EpisodeTagsPorts {
    return {
        serverUrl,
        fetchEpisodeTags: (mediaId, signal) => requestLimiter.run(() => buildSeaQuery<EpisodeTags_Response>({
            serverUrl,
            endpoint: API_ENDPOINTS.ANIME_EPISODE_TAGS.GetAnimeEpisodeTags.endpoint.replace("{id}", String(mediaId)),
            method: "GET",
            // An older server answers 404: no tags, no toast.
            muteError: true,
            timeoutMs: TIMEOUT_MS,
            signal,
        }).then(toEpisodeTagsResponse), signal),
    }
}
