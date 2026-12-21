import assert from "node:assert/strict"
import test from "node:test"
import { QueryClient, QueryObserver } from "@tanstack/query-core"
import { API_ENDPOINTS } from "../src/api/generated/endpoints.ts"
import { refreshAfterPositionSave, refreshEpisodePositionsAfterPlayer } from "../src/api/hooks/continuity-refresh.ts"
import { forgetServersWithoutEpisodeRoute, readEpisodeRoute } from "../src/features/player/infrastructure/episode-progress-request.ts"

const HISTORY = API_ENDPOINTS.CONTINUITY.GetContinuityWatchHistory.key
const EPISODE = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgress.key
const BATCH = API_ENDPOINTS.CONTINUITY.GetContinuityEpisodeProgressBatch.key

// The webOS home (watch history + the Continue watching batch), the anime page and
// the player (one anime's positions) all stay mounted while an episode plays.
async function mountedScreens() {
    // The app's defaults (app/_layout.tsx): staleTime 0.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
    const requests = { history: 0, episode: 0, batch: 0 }
    const observe = (queryKey: unknown[], count: keyof typeof requests) => {
        const observer = new QueryObserver(client, { queryKey, queryFn: async () => { requests[count]++; return {} } })
        return observer.subscribe(() => {})
    }
    const unsubscribe = [observe([HISTORY], "history"), observe([EPISODE, 21], "episode"), observe([BATCH, "21,30"], "batch")]
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.deepEqual(requests, { history: 1, episode: 1, batch: 1 })
    return { client, requests, stop: () => unsubscribe.forEach(fn => fn()) }
}

test("a position save while the player is open asks only for the watch history again (review of #122)", async () => {
    const { client, requests, stop } = await mountedScreens()
    for (let save = 0; save < 4; save++) await refreshAfterPositionSave(client, true)
    // Before: 3 requests per save (history, the anime's positions and the batch).
    assert.deepEqual(requests, { history: 5, episode: 1, batch: 1 })
    // When the player closes, the positions are read once for the screens shown.
    await refreshEpisodePositionsAfterPlayer(client)
    assert.deepEqual(requests, { history: 5, episode: 2, batch: 2 })
    stop()
    client.clear()
})

test("the last save, answered after the player closed, reads the positions again at once", async () => {
    const { client, requests, stop } = await mountedScreens()
    await refreshAfterPositionSave(client, false)
    assert.deepEqual(requests, { history: 2, episode: 2, batch: 2 })
    stop()
    client.clear()
})

test("an older server's missing route is asked once per run, not on every save", async () => {
    forgetServersWithoutEpisodeRoute()
    let calls = 0
    const notFound = async () => { calls++; throw { status: 404, error: "Unknown error occurred" } }
    assert.equal(await readEpisodeRoute("http://old", notFound), null)
    assert.equal(await readEpisodeRoute("http://old", notFound), null)
    assert.equal(await readEpisodeRoute("http://old", notFound), null)
    assert.equal(calls, 1)
    // Another server is still asked; a real error is still thrown.
    assert.deepEqual(await readEpisodeRoute("http://new", async () => { calls++; return [] }), [])
    assert.equal(calls, 2)
    await assert.rejects(readEpisodeRoute("http://new", async () => { throw { status: 500, error: "boom" } }))
    assert.deepEqual(await readEpisodeRoute("http://new", async () => [1]), [1])
    forgetServersWithoutEpisodeRoute()
})

test("only an HTTP 404 or 405 is remembered as a missing route; a 'not found' message isn't (review of #122)", async () => {
    forgetServersWithoutEpisodeRoute()
    const { isRouteUnsupportedStatus } = await import("../src/features/player/infrastructure/episode-progress-request.ts")
    assert.equal(isRouteUnsupportedStatus({ status: 404, error: "Unknown error occurred" }), true)
    assert.equal(isRouteUnsupportedStatus({ status: 405, error: "Method Not Allowed" }), true)
    assert.equal(isRouteUnsupportedStatus({ status: 500, error: "record not found" }), false)
    assert.equal(isRouteUnsupportedStatus({ error: "route not found" }), false)
    assert.equal(isRouteUnsupportedStatus(null), false)
    let calls = 0
    // A 500 that says "not found": that request falls back quietly, the next one asks again.
    const recordNotFound = async () => { calls++; throw { status: 500, error: "record not found" } }
    assert.equal(await readEpisodeRoute("http://srv", recordNotFound), null)
    assert.deepEqual(await readEpisodeRoute("http://srv", async () => { calls++; return [7] }), [7])
    assert.equal(calls, 2)
    // A message without a status: not remembered either.
    assert.equal(await readEpisodeRoute("http://srv", async () => { calls++; throw { error: "route not found" } }), null)
    assert.deepEqual(await readEpisodeRoute("http://srv", async () => { calls++; return [] }), [])
    assert.equal(calls, 4)
    forgetServersWithoutEpisodeRoute()
})

test("a stream start's prefetch and the player opening seconds later make one request, not two (review of #122)", async () => {
    const { EPISODE_POSITIONS_STALE_MS } = await import("../src/features/player/infrastructure/episode-progress-request.ts")
    assert.equal(EPISODE_POSITIONS_STALE_MS, 30_000)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
    let requests = 0
    const options = { queryKey: [EPISODE, 21], queryFn: async () => { requests++; return [] }, staleTime: EPISODE_POSITIONS_STALE_MS }
    await client.prefetchQuery(options)
    // The player's query mounts a few seconds later.
    const observer = new QueryObserver(client, options)
    const stop = observer.subscribe(() => {})
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(requests, 1)
    // A save with the player closed still reads them again at once.
    await refreshAfterPositionSave(client, false)
    assert.equal(requests, 2)
    stop()
    client.clear()
    // Both the query and the prefetch use it.
    const { readFileSync } = await import("node:fs")
    const api = readFileSync(new URL("../src/features/player/infrastructure/episode-progress-api.ts", import.meta.url), "utf8")
    assert.equal(api.match(/staleTime: EPISODE_POSITIONS_STALE_MS/g)?.length, 2)
})

test("a remembered missing route is asked again after the live connection comes back (a proxy 404 during a restart doesn't stick)", async () => {
    forgetServersWithoutEpisodeRoute()
    const { noteReconnect } = await import("../src/lib/connection-epoch.ts")
    let calls = 0
    // The server restarts: its proxy answers 404 meanwhile.
    assert.equal(await readEpisodeRoute("http://srv", async () => { calls++; throw { status: 404, error: "Not Found" } }), null)
    assert.equal(await readEpisodeRoute("http://srv", async () => { calls++; return [1] }), null, "remembered while connected")
    assert.equal(calls, 1)
    // The live connection drops and comes back: the server is asked again.
    noteReconnect()
    assert.deepEqual(await readEpisodeRoute("http://srv", async () => { calls++; return [1] }), [1])
    assert.equal(calls, 2)
    forgetServersWithoutEpisodeRoute()
})
