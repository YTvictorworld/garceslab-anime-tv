import assert from "node:assert/strict"
import test from "node:test"
import type { EpisodeTagsPorts } from "../src/features/episode-tags/application/ports.ts"
import type { EpisodeTagMap, EpisodeTagsResponse } from "../src/features/episode-tags/domain/episode-tags.ts"

/**
 * The episode tags' data hooks get the server through the feature's own
 * context (refactor plan, option (b)): the app's provider puts the real
 * implementation there, and this test a fake port. It renders the hooks with
 * react-dom's real scheduler and React Query, and checks the cache key the
 * app has always used, so moving the hook doesn't change caching.
 */

// The little of the DOM react-dom touches for a tree that renders nothing.
const g = globalThis as Record<string, unknown>
g.window ??= globalThis
g.document ??= { activeElement: null }
g.HTMLIFrameElement ??= class {}
g.dispatchEvent ??= () => true
const newContainer = () => ({
    nodeType: 1, nodeName: "DIV", tagName: "DIV", textContent: "",
    ownerDocument: { nodeType: 9, defaultView: globalThis, addEventListener() {}, removeEventListener() {} },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {}, insertBefore() {},
})

const React = (await import("react")).default
// @ts-expect-error: react-dom has no type declarations in this project
const { createRoot } = await import("react-dom/client")
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query")
const { EpisodeTagsPortsContext } = await import("../src/features/episode-tags/application/ports-context.ts")
const { useEpisodeTag, useEpisodeTags } = await import("../src/features/episode-tags/application/use-episode-tags.ts")

const BLEACH: EpisodeTagsResponse = {
    status: "ready",
    malId: 269,
    hasNonCanon: true,
    episodes: { "32": "canon", "33": "filler", "34": "recap", "35": "mixed" },
}

function fakePorts(serverUrl: string | null, answer: EpisodeTagsResponse | undefined = BLEACH) {
    const calls: number[] = []
    const ports: EpisodeTagsPorts = {
        serverUrl,
        fetchEpisodeTags: async (mediaId) => {
            calls.push(mediaId)
            return answer
        },
    }
    return { ports, calls }
}

const settle = () => new Promise(done => setTimeout(done, 10))
// No garbage-collection timer (5 minutes by default) keeps node running after the tests.
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })

/**
 * Renders `use` inside the providers and returns what it gave on the last
 * render, once nothing is being fetched and `ready` accepts it (waiting for
 * React's commit, not a fixed time, so a slow runner doesn't fail it).
 */
async function renderHook<T>(use: () => T, ports: EpisodeTagsPorts | null, options: { client?: InstanceType<typeof QueryClient>, copies?: number, ready?: (value: T) => boolean } = {}) {
    const { client = newClient(), copies = 1, ready = () => true } = options
    const seen: T[] = []
    function Probe() {
        seen.push(use())
        return null
    }
    const probes = Array.from({ length: copies }, (_, i) => React.createElement(Probe, { key: i }))
    const tree = ports
        ? React.createElement(EpisodeTagsPortsContext.Provider, { value: ports }, probes)
        : probes
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client }, tree))
    const until = Date.now() + 5000
    while (!(seen.length > 0 && client.isFetching() === 0 && ready(seen.at(-1) as T))) {
        assert.ok(Date.now() < until, "the hook didn't settle within 5 s")
        await settle()
    }
    // One more turn: a fetch that should not happen would have started by now.
    await settle()
    root.unmount()
    return { last: seen.at(-1) as T, client }
}

test("useEpisodeTags reads the tags through the fake port from the context", async () => {
    const { ports, calls } = fakePorts("http://192.0.2.10:43211")
    const { last, client } = await renderHook(() => useEpisodeTags(269), ports, { ready: tags => tags !== null })
    assert.deepEqual(calls, [269])
    assert.deepEqual([...(last as EpisodeTagMap).entries()], [[32, "canon"], [33, "filler"], [34, "recap"], [35, "mixed"]])
    // Same cache entry as before the move: ["episode-tags", mediaId, serverUrl].
    assert.deepEqual(client.getQueryCache().getAll().map(query => query.queryKey), [["episode-tags", 269, "http://192.0.2.10:43211"]])
    assert.deepEqual(client.getQueryData(["episode-tags", 269, "http://192.0.2.10:43211"]), BLEACH)
})

test("useEpisodeTag gives one episode's tag, and several cards share one request", async () => {
    const { ports, calls } = fakePorts("http://192.0.2.10:43211")
    const { last } = await renderHook(() => useEpisodeTag(269, 33), ports, { copies: 3, ready: kind => kind !== undefined })
    assert.equal(last, "filler")
    assert.deepEqual(calls, [269])
})

test("nothing is asked without a server or an anime, and an all-canon anime shows no tags", async () => {
    const noServer = fakePorts(null)
    assert.equal((await renderHook(() => useEpisodeTags(269), noServer.ports)).last, null)
    assert.deepEqual(noServer.calls, [])

    const noAnime = fakePorts("http://192.0.2.10:43211")
    assert.equal((await renderHook(() => useEpisodeTags(null), noAnime.ports)).last, null)
    assert.equal((await renderHook(() => useEpisodeTag(269, null), noAnime.ports)).last, undefined)
    assert.deepEqual(noAnime.calls, [])

    const allCanon = fakePorts("http://192.0.2.10:43211", { status: "ready", malId: 1, hasNonCanon: false, episodes: { "1": "canon" } })
    assert.equal((await renderHook(() => useEpisodeTags(1), allCanon.ports, { ready: () => allCanon.calls.length > 0 })).last, null)
    assert.deepEqual(allCanon.calls, [1])
})

test("another server is another cache entry", async () => {
    const client = newClient()
    const first = fakePorts("http://192.0.2.10:43211")
    await renderHook(() => useEpisodeTags(269), first.ports, { client, ready: tags => tags !== null })
    const second = fakePorts("http://192.0.2.20:43211")
    await renderHook(() => useEpisodeTags(269), second.ports, { client, ready: tags => tags !== null })
    assert.deepEqual(first.calls, [269])
    assert.deepEqual(second.calls, [269])
})

test("without the provider the hook says what is missing", async () => {
    const errors: unknown[] = []
    const original = console.error
    console.error = () => {}
    try {
        function Probe() {
            useEpisodeTags(269)
            return null
        }
        const root = createRoot(newContainer() as never, { onUncaughtError: (error: unknown) => errors.push(error) })
        root.render(React.createElement(QueryClientProvider, { client: newClient() }, React.createElement(Probe)))
        const until = Date.now() + 5000
        while (!errors.length && Date.now() < until) await settle()
        root.unmount()
    } finally {
        console.error = original
    }
    assert.match(String(errors[0]), /no EpisodeTagsProvider/)
})
