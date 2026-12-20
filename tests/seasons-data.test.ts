import assert from "node:assert/strict"
import test from "node:test"
import type { SeasonsPorts } from "../src/features/seasons/application/ports.ts"
import type { FranchiseEntry, FranchiseMedia, FranchiseRelations } from "../src/features/seasons/domain/franchise.ts"

/**
 * The seasons row's data hook gets the server through the feature's own
 * context (refactor plan, option (b)): the app's provider puts the real
 * implementation there, and this test a fake port. It renders the hook with
 * react-dom's real scheduler and React Query, and checks the cache keys and
 * options, the two-at-a-time walk and the reuse of the Details tab's entry the
 * app has always had, so moving the hook doesn't change them.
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
const { SeasonsPortsContext } = await import("../src/features/seasons/application/ports-context.ts")
const { useAnimeFranchise } = await import("../src/features/seasons/application/use-anime-franchise.ts")

const SERVER = "http://192.0.2.10:43211"

const media = (id: number, year: number, format = "TV"): FranchiseMedia => ({
    id,
    type: "ANIME",
    format,
    title: { userPreferred: `Entry ${id}` },
    startDate: { year },
})

/**
 * A franchise around entry 5: Season 1 (4) before it, two sequels (6 and 7,
 * a branch) after it, and a movie (10) beside it.
 */
const RELATIONS: Record<number, FranchiseRelations> = {
    4: { id: 4, edges: [{ relationType: "SEQUEL", node: media(5, 2012) }] },
    5: {
        id: 5,
        edges: [
            { relationType: "PREQUEL", node: media(4, 2010) },
            { relationType: "SEQUEL", node: media(6, 2014) },
            { relationType: "SEQUEL", node: media(7, 2016) },
            { relationType: "SIDE_STORY", node: media(10, 2013, "MOVIE") },
        ],
    },
    6: { id: 6, edges: [{ relationType: "PREQUEL", node: media(5, 2012) }] },
    7: { id: 7, edges: [{ relationType: "PREQUEL", node: media(5, 2012) }] },
}
const CURRENT = media(5, 2012)

type Options = {
    serverUrl?: string | null
    /** Entries the Details tab already has in full. */
    inDetails?: number[]
}

function fakePorts({ serverUrl = SERVER, inDetails = [] }: Options = {}) {
    const fetched: number[] = []
    /** Requests React Query cancelled (the entry left the plan before its answer), and the rest. */
    const aborted: number[] = []
    const answered: number[] = []
    let inFlight = 0
    let maxInFlight = 0
    const ports: SeasonsPorts = {
        serverUrl,
        fetchRelations: async (id, signal) => {
            fetched.push(id)
            inFlight++
            maxInFlight = Math.max(maxInFlight, inFlight)
            await new Promise(done => setTimeout(done, 20))
            inFlight--
            if (signal?.aborted) aborted.push(id)
            else answered.push(id)
            return RELATIONS[id] ?? { id, edges: [] }
        },
        relationsFromDetails: id => inDetails.includes(id) ? RELATIONS[id] : undefined,
    }
    return { ports, fetched, aborted, answered, maxInFlight: () => maxInFlight }
}

const settle = () => new Promise(done => setTimeout(done, 10))
// No garbage-collection timer (5 minutes by default) keeps node running after the tests.
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })

async function waitFor(done: () => boolean, ms = 5000) {
    const until = Date.now() + ms
    while (!done()) {
        assert.ok(Date.now() < until, `the hook didn't settle within ${ms} ms`)
        await settle()
    }
}

type HookOptions = { enabled: boolean; showAdult: boolean }

/** Renders the hook inside the providers; `last()` is what it gave on the last render. */
function render(ports: SeasonsPorts, options: HookOptions = { enabled: true, showAdult: false }, client = newClient()) {
    const seen: FranchiseEntry[][] = []
    function Probe() {
        seen.push(useAnimeFranchise(CURRENT, options))
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(SeasonsPortsContext.Provider, { value: ports }, React.createElement(Probe))))
    return {
        client,
        last: () => seen.at(-1) ?? [],
        unmount: async ({ keepCache = false } = {}) => {
            root.unmount()
            // A request still running would add its answer after the clear, and the hook's own
            // gcTime (30 minutes) would then keep node running.
            await waitFor(() => client.isFetching() === 0)
            if (!keepCache) client.clear()
        },
    }
}

const labels = (entries: FranchiseEntry[]) => entries.map(entry => `${entry.label}:${entry.media.id}`)

/**
 * Entry 5's answer alone already gives the whole row (its edges name 4, 6, 7 and 10), so
 * the walk is over only when every expected entry was answered and nothing is running.
 */
const walked = (answered: number[], ids: number[], client: { isFetching(): number }) =>
    ids.every(id => answered.includes(id)) && client.isFetching() === 0

test("useAnimeFranchise walks the franchise through the fake port, with the same cache keys and options as before", async () => {
    const { ports, fetched, answered } = fakePorts()
    const view = render(ports)
    try {
        await waitFor(() => walked(answered, [4, 5, 6, 7], view.client))
        assert.deepEqual(labels(view.last()), ["Season 1:4", "Season 2:5", "Season 3:6", "Season 4:7", "Movie:10"])
        assert.deepEqual([...fetched].sort((a, b) => a - b), [4, 5, 6, 7])
        // Same cache entries as before the move: ["anime-franchise-relations", id].
        const queries = view.client.getQueryCache().getAll()
        assert.deepEqual(
            queries.map(query => query.queryKey).sort((a, b) => Number(a[1]) - Number(b[1])),
            [4, 5, 6, 7].map(id => ["anime-franchise-relations", id]),
        )
        for (const query of queries) {
            const options = query.options as Record<string, unknown>
            assert.equal(options.staleTime, 6 * 60 * 60 * 1000)
            assert.equal(options.gcTime, 30 * 60 * 1000)
            assert.equal(options.retry, 1)
            assert.equal(options.refetchOnWindowFocus, false)
            assert.equal(options.refetchOnReconnect, false)
        }
    } finally {
        await view.unmount()
    }
})

test("the walk asks for two entries at a time at most, the open entry first", async () => {
    const { ports, fetched, answered, maxInFlight } = fakePorts()
    const view = render(ports)
    try {
        await waitFor(() => walked(answered, [4, 5, 6, 7], view.client))
        assert.equal(fetched[0], 5)
        // After entry 5, three entries (4, 6, 7) are missing at once.
        assert.equal(maxInFlight(), 2)
    } finally {
        await view.unmount()
    }
})

test("entries the Details tab already has are not asked again, and no entry is asked twice (#118)", async () => {
    const { ports, fetched, aborted, answered } = fakePorts({ inDetails: [5, 6] })
    const view = render(ports)
    try {
        await waitFor(() => walked(answered, [4, 7], view.client))
        assert.equal(view.last().length, 5)
        // 5 and 6 come from the Details tab's entries. Before #118, entry 4's first request was
        // cancelled (the walk shrank back to the open entry while its relations were only in
        // the Details tab's cache) and sent again; now each missing entry is asked once.
        assert.ok(!fetched.includes(5) && !fetched.includes(6), `asked again: ${fetched}`)
        assert.deepEqual(aborted, [])
        assert.deepEqual([...fetched].sort((a, b) => a - b), [4, 7])
        assert.deepEqual([...answered].sort((a, b) => a - b), [4, 7])
    } finally {
        await view.unmount()
    }
})

test("a franchise already in the cache shows at once, without asking again", async () => {
    const client = newClient()
    const first = fakePorts()
    const view = render(first.ports, undefined, client)
    try {
        await waitFor(() => walked(first.answered, [4, 5, 6, 7], client))
    } finally {
        // Leaving the page keeps the cache, as the app's client does.
        await view.unmount({ keepCache: true })
    }
    const second = fakePorts()
    const again = render(second.ports, undefined, client)
    try {
        // The first render already has the whole row: the plan comes from the cache.
        assert.equal(again.last().length, 0)
        await waitFor(() => again.last().length === 5)
        await settle()
        assert.deepEqual(second.fetched, [])
    } finally {
        await again.unmount()
    }
})

test("nothing is asked without a server or while the row is off (offline)", async () => {
    for (const [options, hook] of [
        [{ serverUrl: null }, { enabled: true, showAdult: false }],
        [{}, { enabled: false, showAdult: false }],
    ] as Array<[Options, HookOptions]>) {
        const { ports, fetched } = fakePorts(options)
        const view = render(ports, hook)
        try {
            await settle()
            await settle()
            assert.deepEqual(view.last(), [])
            assert.deepEqual(fetched, [])
        } finally {
            await view.unmount()
        }
    }
})

test("without the provider the hook says what is missing", async () => {
    const errors: unknown[] = []
    const original = console.error
    console.error = () => {}
    try {
        function Probe() {
            useAnimeFranchise(CURRENT, { enabled: true, showAdult: false })
            return null
        }
        const client = newClient()
        const root = createRoot(newContainer() as never, { onUncaughtError: (error: unknown) => errors.push(error) })
        root.render(React.createElement(QueryClientProvider, { client }, React.createElement(Probe)))
        const until = Date.now() + 5000
        while (!errors.length && Date.now() < until) await settle()
        root.unmount()
        client.clear()
    } finally {
        console.error = original
    }
    assert.match(String(errors[0]), /no SeasonsProvider/)
})
