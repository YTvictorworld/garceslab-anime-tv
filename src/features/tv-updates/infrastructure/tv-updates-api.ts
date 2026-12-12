import { buildSeaQuery, type SeaError } from "@/api/client/requests"
import type { TVUpdatesPorts } from "../application/ports"
import { parseActionResponse, parseTVUpdatesResponse } from "../domain/tv-updates"

// Garceslab Anime: the server's proxy for the self-hoster's TV updater (docs/features/tv-updates.md).
// These routes aren't in the generated Seanime endpoints, so their answers arrive untyped and
// the domain's parsers turn them into the feature's own types.
const TV_UPDATES_ENDPOINTS = {
    status: "/api/v1/tv-updates/status",
    install: "/api/v1/tv-updates/install",
    later: "/api/v1/tv-updates/later",
} as const

const TIMEOUT_MS = 10000

/**
 * The TV updates ports that talk to the server, implemented with
 * /api/v1/tv-updates/status, /install and /later. Failed requests reject with
 * the API client's error (`SeaError`: `error`, `status`).
 */
export function createTVUpdatesApi(serverUrl: string | null | undefined): Pick<TVUpdatesPorts, "serverUrl" | "fetchStatus" | "install" | "skipBuild"> {
    return {
        serverUrl,
        fetchStatus: async (signal) => {
            try {
                const data = await buildSeaQuery<unknown>({
                    serverUrl,
                    endpoint: TV_UPDATES_ENDPOINTS.status,
                    method: "GET",
                    muteError: true,
                    timeoutMs: TIMEOUT_MS,
                    signal,
                })
                return parseTVUpdatesResponse(data)
            }
            catch (error) {
                // An older server without the routes: no update UI, no error.
                if ((error as SeaError)?.status === 404) return { kind: "not-configured" }
                throw error
            }
        },
        install: () => buildSeaQuery<unknown>({
            serverUrl,
            endpoint: TV_UPDATES_ENDPOINTS.install,
            method: "POST",
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }).then(parseActionResponse),
        skipBuild: () => buildSeaQuery<unknown>({
            serverUrl,
            endpoint: TV_UPDATES_ENDPOINTS.later,
            method: "POST",
            muteError: true,
            timeoutMs: TIMEOUT_MS,
        }).then(parseActionResponse),
    }
}
