import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import type { MyListsPorts } from "../src/features/my-lists/application/ports.ts"
import { listStatusLabel, type RawAnimeCollection } from "../src/features/my-lists/domain/list-status.ts"
import type { SearchPorts } from "../src/features/search/application/ports.ts"
import type { AnimeSearchPage } from "../src/features/search/domain/search-anime.ts"
import { resultLabels } from "../src/features/search/domain/result-labels.ts"
import type { SearchParams } from "../src/lib/search/search.atoms.ts"

/**
 * Issue #76: the Anime tab's search only found titles of the server's library
 * (titles with local files, plus "Currently watching" streams), because it
 * filtered that list on the TV. Now both search buttons open the one search
 * screen, which searches the whole AniList catalogue and labels the results
 * that are in the profile's lists.
 */

const ROOT = path.join(import.meta.dirname, "..")
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8")

test("the Anime tab's search button opens the catalogue search, the same screen as Discover's (#76)", () => {
    // The button on the Anime tab still goes to its route...
    assert.match(read("src/features/home/presentation/tv-library-screen.tsx"), /router\.push\("\/\(app\)\/\(tabs\)\/\(library\)\/search"/)
    // ...which now renders Discover's screen on the TV, not a filter of the library.
    const animeTab = read("app/(app)/(tabs)/(library)/search.tsx")
    const discover = read("app/(app)/(tabs)/discover/search.tsx")
    for (const route of [animeTab, discover]) {
        assert.match(route, /import \{[^}]*\bTVSearchScreen\b[^}]*\} from "@\/features\/search"/)
        assert.match(route, /<TVSearchScreen \/>/)
    }
    assert.doesNotMatch(animeTab, /LibrarySearchScreen \/>|useAnimeLibraryCollection|filterEntriesByTitle/)
    // The library-only screen is gone.
    assert.equal(existsSync(path.join(ROOT, "src/features/search/presentation/tv-library-search-screen.tsx")), false)
    assert.doesNotMatch(read("src/features/search/index.ts"), /TVLibrarySearchScreen/)
})

// The screen's data, as tv-search-screen.tsx puts it together: the AniList
// search (search's port) and the list statuses (my-lists' port), each with a
// fake. Rendered with react-dom and React Query, as in search-data.test.ts.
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
const { MyListsPortsContext } = await import("../src/features/my-lists/application/ports-context.ts")
const { useListStatusById } = await import("../src/features/my-lists/application/use-list-status.ts")

const SERVER = "http://192.0.2.10:43211"
const BLEACH = 269
const BLEACH_TYBW = 41467
const ONE_PIECE = 21

const params = (title: string): SearchParams => ({
    title, sorting: "SCORE_DESC", genre: [], tags: [], status: [], format: null, season: null,
    year: null, minScore: null, isAdult: false, countryOfOrigin: null, type: "anime",
})

// AniList's answers: Bleach is in nobody's library or lists here.
const CATALOGUE: Record<string, AnimeSearchPage> = {
    bleach: { Page: { pageInfo: { currentPage: 1, hasNextPage: false }, media: [
        { id: BLEACH, title: { romaji: "Bleach" }, format: "TV" },
        { id: BLEACH_TYBW, title: { romaji: "Bleach: Sennen Kessen-hen" }, format: "TV" },
    ] } },
    "one piece": { Page: { pageInfo: { currentPage: 1, hasNextPage: false }, media: [{ id: ONE_PIECE, title: { romaji: "One Piece" }, format: "TV" }] } },
}

// The profile's lists: only One Piece, watching, episode 53.
const LISTS: RawAnimeCollection = {
    MediaListCollection: { lists: [{ status: "CURRENT", entries: [{ status: "CURRENT", progress: 53, media: { id: ONE_PIECE } }] }] },
}

const searchPorts: SearchPorts = {
    serverUrl: SERVER,
    listAnime: async search => CATALOGUE[search.title ?? ""],
    suggestTitles: async () => [],
    openAnime: () => {},
}
const myListsPorts: MyListsPorts = { serverUrl: SERVER, fetchRawAnimeCollection: async () => LISTS }

const settle = () => new Promise(done => setTimeout(done, 10))

/** The results the screen shows for `title`, each with its label (or none). */
async function searchFor(title: string) {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
    let shown: { id: number, label: string | undefined }[] | undefined
    let statusesLoaded = false
    function Probe() {
        const search = useInfiniteAnimeSearch(params(title), true)
        const statuses = useListStatusById()
        statusesLoaded = statuses.size > 0
        const media = search.data?.pages.flatMap(page => page?.Page?.media ?? []) ?? []
        const labels = resultLabels(media, id => {
            const entry = statuses.get(id)
            return entry ? listStatusLabel(entry) : undefined
        })
        shown = search.data ? media.map(item => ({ id: item.id, label: labels.get(item.id) })) : undefined
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(MyListsPortsContext.Provider, { value: myListsPorts },
            React.createElement(SearchPortsContext.Provider, { value: searchPorts }, React.createElement(Probe)))))
    const until = Date.now() + 5000
    while (!(shown && statusesLoaded && client.isFetching() === 0)) {
        assert.ok(Date.now() < until, "the search didn't settle within 5 s")
        await settle()
    }
    root.unmount()
    return shown
}

test("a title that is not in your library or lists is found (#76)", async () => {
    assert.deepEqual(await searchFor("bleach"), [
        { id: BLEACH, label: undefined },
        { id: BLEACH_TYBW, label: undefined },
    ])
})

test("a title in your lists is found with its status", async () => {
    assert.deepEqual(await searchFor("one piece"), [{ id: ONE_PIECE, label: "Watching · Ep 53" }])
})

test("resultLabels labels only the results that have a status", () => {
    const labels = resultLabels([{ id: 1 }, { id: 2 }, { id: 3 }], id => (id === 2 ? "Planning" : undefined))
    assert.deepEqual([...labels], [[2, "Planning"]])
})
