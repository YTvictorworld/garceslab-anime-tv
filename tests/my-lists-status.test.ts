import assert from "node:assert/strict"
import test from "node:test"
import { API_ENDPOINTS } from "../src/api/generated/endpoints.ts"
import type { MyListsPorts } from "../src/features/my-lists/application/ports.ts"
import { listStatusByMediaId, listStatusLabel, type ListEntryStatus, type RawAnimeCollection } from "../src/features/my-lists/domain/list-status.ts"

/**
 * "Is this anime in my lists?" (my-lists' contract that search labels its
 * results with): the mediaId -> status map from the raw collection, its
 * labels, and the data hook with a fake port in the feature's context.
 */

const ONE_PIECE = 21
const BLEACH = 269
const FRIEREN = 154587
const AOT = 16498

const COLLECTION: RawAnimeCollection = {
    MediaListCollection: {
        lists: [
            // A custom list first: the status list's entry still wins.
            { isCustomList: true, entries: [{ status: "PLANNING", progress: 0, media: { id: ONE_PIECE } }, { status: "PAUSED", progress: 12, media: { id: AOT } }] },
            { status: "CURRENT", entries: [{ status: "CURRENT", progress: 53, media: { id: ONE_PIECE } }] },
            { status: "COMPLETED", entries: [{ status: "COMPLETED", progress: 28, media: { id: FRIEREN } }] },
        ],
    },
}

test("the map has every anime of the lists, with its status and episode", () => {
    const byId = listStatusByMediaId(COLLECTION)
    assert.deepEqual(byId.get(ONE_PIECE), { status: "CURRENT", progress: 53 })
    assert.deepEqual(byId.get(FRIEREN), { status: "COMPLETED", progress: 28 })
    // Only in a custom list: it is still in your lists.
    assert.deepEqual(byId.get(AOT), { status: "PAUSED", progress: 12 })
    assert.equal(byId.has(BLEACH), false)
    assert.equal(byId.size, 3)
})

test("no collection (not loaded, no AniList account) is an empty map", () => {
    assert.equal(listStatusByMediaId(undefined).size, 0)
    assert.equal(listStatusByMediaId(null).size, 0)
    assert.equal(listStatusByMediaId({}).size, 0)
    assert.equal(listStatusByMediaId({ MediaListCollection: { lists: [{ status: "CURRENT", entries: [{ progress: 3 }] }] } }).size, 0)
})

test("an entry without its own status takes its list's", () => {
    const byId = listStatusByMediaId({ MediaListCollection: { lists: [{ status: "PLANNING", entries: [{ media: { id: BLEACH } }] }] } })
    assert.deepEqual(byId.get(BLEACH), { status: "PLANNING", progress: 0 })
})

test("the label says the status, and the episode where it matters", () => {
    const label = (status: ListEntryStatus["status"], progress: number) => listStatusLabel({ status, progress })
    assert.equal(label("CURRENT", 53), "Watching · Ep 53")
    assert.equal(label("REPEATING", 4), "Rewatching · Ep 4")
    assert.equal(label("PAUSED", 12), "Paused · Ep 12")
    assert.equal(label("DROPPED", 2), "Dropped · Ep 2")
    assert.equal(label("CURRENT", 0), "Watching")
    assert.equal(label("PLANNING", 0), "Planning")
    // Completed: the episode count says nothing new.
    assert.equal(label("COMPLETED", 28), "Completed")
})

// The data hook, rendered with react-dom and React Query (as in episode-tags-data.test.ts).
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
const { MyListsPortsContext } = await import("../src/features/my-lists/application/ports-context.ts")
const { useListStatusById } = await import("../src/features/my-lists/application/use-list-status.ts")

const settle = () => new Promise(done => setTimeout(done, 10))
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })

function fakePorts(serverUrl: string | null) {
    let calls = 0
    const ports: MyListsPorts = {
        serverUrl,
        fetchRawAnimeCollection: async () => {
            calls++
            return COLLECTION
        },
    }
    return { ports, calls: () => calls }
}

async function renderStatus(ports: MyListsPorts, client = newClient(), ready: (map: ReadonlyMap<number, ListEntryStatus>) => boolean = () => true) {
    const seen: ReadonlyMap<number, ListEntryStatus>[] = []
    function Probe() {
        seen.push(useListStatusById())
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(MyListsPortsContext.Provider, { value: ports }, React.createElement(Probe))))
    const until = Date.now() + 5000
    while (!(seen.length > 0 && client.isFetching() === 0 && ready(seen.at(-1)!))) {
        assert.ok(Date.now() < until, "the hook didn't settle within 5 s")
        await settle()
    }
    await settle()
    root.unmount()
    return { last: seen.at(-1)!, client }
}

test("useListStatusById reads the collection through the fake port, in the My Lists screen's cache entry", async () => {
    const { ports, calls } = fakePorts("http://192.0.2.10:43211")
    const { last, client } = await renderStatus(ports, newClient(), map => map.size > 0)
    assert.equal(calls(), 1)
    assert.equal(listStatusLabel(last.get(ONE_PIECE)!), "Watching · Ep 53")
    // The key of useGetRawAnimeCollection (My Lists, the schedule): the lists are asked for once.
    assert.deepEqual(client.getQueryCache().getAll().map(query => query.queryKey), [[API_ENDPOINTS.ANILIST.GetRawAnimeCollection.key]])
})

test("nothing is asked without a server", async () => {
    const { ports, calls } = fakePorts(null)
    const { last } = await renderStatus(ports)
    assert.equal(last.size, 0)
    assert.equal(calls(), 0)
})
