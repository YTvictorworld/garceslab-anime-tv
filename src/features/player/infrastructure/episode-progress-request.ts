// Pure (no imports) so node --test can load it: how the per-episode positions
// are asked for, and how an older server without the route is recognised.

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
