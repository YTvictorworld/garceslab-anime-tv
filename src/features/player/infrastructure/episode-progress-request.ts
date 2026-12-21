// Pure (only the connection's reconnect count) so node --test can load it: how the per-episode positions
// are asked for, and how an older server without the route is recognised.
import { connectionEpoch } from "@/lib/connection-epoch"

/**
 * How long one anime's positions count as fresh: the stream start's prefetch
 * and the player that opens seconds later share one request. A saved position,
 * the server's progress events and a reconnection still mark them out of date
 * at once.
 */
export const EPISODE_POSITIONS_STALE_MS = 30_000

/** How many anime one batch request may ask for (the server refuses more). */
export const EPISODE_PROGRESS_BATCH_LIMIT = 100

/**
 * The anime ids of the batch requests: whole positive numbers, each once,
 * sorted (so the same row asks with the same key), in groups the server accepts.
 */
export function episodeProgressBatches(mediaIds: readonly number[], limit = EPISODE_PROGRESS_BATCH_LIMIT): number[][] {
    const ids = Array.from(new Set(mediaIds.filter(id => Number.isInteger(id) && id > 0))).sort((a, b) => a - b)
    const batches: number[][] = []
    for (let i = 0; i < ids.length; i += limit) batches.push(ids.slice(i, i + limit))
    return batches
}

/**
 * Whether the request failed because the server doesn't have the route: a
 * server from before the per-episode positions answers 404 (Echo's "Not
 * Found", which the app reads as "Unknown error occurred") or 405, or says
 * "not found" for the route. Then the watch history is used instead, quietly.
 */
export function isRouteMissingError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false
    const { status, error: message } = error as { status?: unknown; error?: unknown }
    if (status === 404 || status === 405) return true
    return typeof message === "string" && /route not found|not found/i.test(message) && !/_NOT_FOUND/.test(message)
}

/**
 * Whether the answer proves the server has no such route: only the HTTP status
 * 404 or 405. A message that only says "not found" (a 500 "record not found",
 * say) still falls back quietly for that request, but isn't remembered.
 */
export function isRouteUnsupportedStatus(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false
    const { status } = error as { status?: unknown }
    return status === 404 || status === 405
}

/**
 * The servers (by URL) that answered without the per-episode routes, with the
 * connection's reconnect count then: an answer from before the last reconnect
 * is dropped (a proxy's 404 while the server restarted, or a server updated
 * since).
 */
const serversWithoutRoute = new Map<string, number>()

/**
 * Asks one of the per-episode routes, or answers null for an older server
 * without them: the first such answer (HTTP 404 or 405, see
 * isRouteUnsupportedStatus) is remembered until the live connection drops and
 * comes back (or the app restarts),
 * so it isn't asked again on every save, page or player (two extra 404s every
 * 15 s before). Other errors are thrown as they are.
 */
export async function readEpisodeRoute<T>(serverUrl: string | null | undefined, request: () => Promise<T | undefined>): Promise<T | null> {
    const server = serverUrl ?? ""
    if (serversWithoutRoute.get(server) === connectionEpoch()) return null
    try {
        return (await request()) ?? null
    }
    catch (error) {
        if (isRouteMissingError(error)) {
            if (isRouteUnsupportedStatus(error)) serversWithoutRoute.set(server, connectionEpoch())
            return null
        }
        throw error
    }
}

/** Forgets which servers lack the routes (tests). */
export function forgetServersWithoutEpisodeRoute(): void {
    serversWithoutRoute.clear()
}
