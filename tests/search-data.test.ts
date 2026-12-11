import assert from "node:assert/strict"
import test from "node:test"
import type { SearchPorts } from "../src/features/search/application/ports.ts"
import type { AnimeSearchPage } from "../src/features/search/domain/search-anime.ts"
import type { SearchParams } from "../src/lib/search/search.atoms.ts"

/**
 * Search's data hooks get the server through the feature's own context
 * (refactor plan, option (b)): the app's provider puts the real implementation
 * there, and this test a fake port. It renders the AniList search hook with
 * react-dom's real scheduler and React Query, and checks the cache key the app
 * has always used, so moving the hook doesn't change caching.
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
const { SearchPortsContext } = await import("../src/features/search/application/ports-context.ts")
const { useInfiniteAnimeSearch } = await import("../src/features/search/application/use-anime-search.ts")

const SERVER = "http://192.0.2.10:43211"

// The default search params (src/lib/search/search.atoms.ts) with a title.
const params = (title: string | null, type: "anime" | "manga" = "anime"): SearchParams => ({
    title,
    sorting: "SCORE_DESC",
    genre: [],
    tags: [],
    status: [],
    format: null,
    season: null,
    year: null,
    minScore: null,
    isAdult: false,
    countryOfOrigin: null,
    type,
})

const page = (current: number, hasNextPage: boolean, ...ids: number[]): AnimeSearchPage => ({
    Page: { pageInfo: { currentPage: current, hasNextPage }, media: ids.map(id => ({ id, title: { romaji: `Anime ${id}` } })) },
})

function fakePorts(serverUrl: string | null, pages: AnimeSearchPage[] = [page(1, true, 269, 834), page(2, false, 1234)]) {
    const calls: { title: string | null, page: number }[] = []
    const ports: SearchPorts = {
        serverUrl,
        listAnime: async (search, pageNumber) => {
            calls.push({ title: search.title, page: pageNumber })
            return pages[pageNumber - 1]
        },
        suggestTitles: async () => [],
        openAnime: () => {},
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
async function renderHook<T>(use: () => T, ports: SearchPorts, options: { client?: InstanceType<typeof QueryClient>, ready?: (value: T) => boolean } = {}) {
    const { client = newClient(), ready = () => true } = options
    const seen: T[] = []
    function Probe() {
        seen.push(use())
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(SearchPortsContext.Provider, { value: ports }, React.createElement(Probe))))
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

test("useInfiniteAnimeSearch asks the fake port from the context, page by page", async () => {
    const { ports, calls } = fakePorts(SERVER)
    const client = newClient()
    const search = params("bleach")
    const seen: ReturnType<typeof useInfiniteAnimeSearch>[] = []
    function Probe() {
        seen.push(useInfiniteAnimeSearch(search, true))
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(SearchPortsContext.Provider, { value: ports }, React.createElement(Probe))))
    const waitFor = async (done: () => boolean) => {
        const until = Date.now() + 5000
        while (!done()) {
            assert.ok(Date.now() < until, "the hook didn't settle within 5 s")
            await settle()
        }
    }
    try {
        await waitFor(() => !!seen.at(-1)?.data && client.isFetching() === 0)
        assert.deepEqual(calls, [{ title: "bleach", page: 1 }])
        assert.equal(seen.at(-1)?.hasNextPage, true)
        // Same cache entry as before the move: ["infinite-anime-search", params, serverUrl].
        assert.deepEqual(client.getQueryCache().getAll().map(query => query.queryKey), [["infinite-anime-search", search, SERVER]])

        // Scrolling to the end asks for page 2, the last one.
        void seen.at(-1)?.fetchNextPage()
        await waitFor(() => seen.at(-1)?.data?.pages.length === 2 && client.isFetching() === 0)
        assert.deepEqual(calls.map(call => call.page), [1, 2])
        assert.deepEqual(seen.at(-1)?.data?.pages.flatMap(p => p?.Page?.media ?? []).map(media => media.id), [269, 834, 1234])
        assert.equal(seen.at(-1)?.hasNextPage, false)
    } finally {
        root.unmount()
    }
})

test("nothing is asked without a server, when disabled, or for a manga search", async () => {
    for (const [serverUrl, enabled, type] of [[null, true, "anime"], [SERVER, false, "anime"], [SERVER, true, "manga"]] as const) {
        const { ports, calls } = fakePorts(serverUrl)
        const { last } = await renderHook(() => useInfiniteAnimeSearch(params("bleach", type), enabled), ports)
        assert.equal(last.data, undefined)
        assert.deepEqual(calls, [])
    }
})

test("another server is another cache entry", async () => {
    const client = newClient()
    const search = params("bleach")
    const first = fakePorts(SERVER)
    await renderHook(() => useInfiniteAnimeSearch(search, true), first.ports, { client, ready: r => !!r.data })
    const second = fakePorts("http://192.0.2.20:43211")
    await renderHook(() => useInfiniteAnimeSearch(search, true), second.ports, { client, ready: r => !!r.data })
    assert.equal(first.calls.length, 1)
    assert.equal(second.calls.length, 1)
})

test("without the provider the hook says what is missing", async () => {
    const errors: unknown[] = []
    const original = console.error
    console.error = () => {}
    try {
        function Probe() {
            useInfiniteAnimeSearch(params("bleach"), true)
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
    assert.match(String(errors[0]), /no SearchProvider/)
})
