import assert from "node:assert/strict"
import test from "node:test"
import type { TVUpdateActionResult, TVUpdatesPorts } from "../src/features/tv-updates/application/ports.ts"
import { INSTALLING_POLL_MS, parseTVUpdatesResponse, STATUS_POLL_MS, type TVUpdatesState } from "../src/features/tv-updates/domain/tv-updates.ts"

/**
 * TV updates' data hooks get the server through the feature's own context
 * (refactor plan, option (b)): the app's provider puts the real implementation
 * there, and this test a fake port. It renders the hooks with react-dom's real
 * scheduler, React Query and Jotai, and checks the cache key, the polling and
 * refetch options and the install / skip flow the app has always had, so moving
 * the hooks doesn't change them.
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
const { createStore, Provider: JotaiProvider } = await import("jotai")
const { TVUpdatesPortsContext } = await import("../src/features/tv-updates/application/ports-context.ts")
const { tvUpdateInstallAtom, useTVUpdateActions, useTVUpdates } = await import("../src/features/tv-updates/application/use-tv-updates.ts")

const SERVER = "http://192.0.2.10:43211"

const READY = parseTVUpdatesResponse({
    configured: true,
    reachable: true,
    status: { channel: "nightly", pending: { version: "1.0.0", commit: "0eff776aaaa", builtAt: "2026-11-27T12:00:00.000Z", changes: [] } },
})

type Options = {
    serverUrl?: string | null
    supported?: boolean
    status?: TVUpdatesState
    install?: () => Promise<TVUpdateActionResult>
    skipBuild?: () => Promise<TVUpdateActionResult>
}

function fakePorts({ serverUrl = SERVER, supported = true, status = READY, install, skipBuild }: Options = {}) {
    const calls = { status: 0, install: 0, skip: 0 }
    const notes: string[] = []
    const ports: TVUpdatesPorts = {
        supported,
        serverUrl,
        fetchStatus: async () => {
            calls.status++
            return status
        },
        install: () => {
            calls.install++
            return install ? install() : Promise.resolve({ ok: true, error: null })
        },
        skipBuild: () => {
            calls.skip++
            return skipBuild ? skipBuild() : Promise.resolve({ ok: true, error: null })
        },
        notify: (kind, message) => notes.push(`${kind}: ${message}`),
    }
    return { ports, calls, notes }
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

/** Renders `use` inside the providers; `seen` holds what it gave on each render. */
function render<T>(use: () => T, ports: TVUpdatesPorts) {
    const client = newClient()
    const store = createStore()
    const seen: T[] = []
    function Probe() {
        seen.push(use())
        return null
    }
    const root = createRoot(newContainer() as never)
    root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(JotaiProvider, { store },
            React.createElement(TVUpdatesPortsContext.Provider, { value: ports }, React.createElement(Probe)))))
    return { client, store, seen, last: () => seen.at(-1) as T, unmount: () => root.unmount() }
}

test("useTVUpdates asks the fake port, with the same cache key, polling and refetch options as before", async () => {
    const { ports, calls } = fakePorts()
    const view = render(() => useTVUpdates(), ports)
    try {
        await waitFor(() => !!view.last()?.data && view.client.isFetching() === 0)
        assert.deepEqual(view.last().data, READY)
        assert.equal(calls.status, 1)
        // Same cache entry as before the move: ["tv-updates-status", serverUrl].
        const queries = view.client.getQueryCache().getAll()
        assert.deepEqual(queries.map(query => query.queryKey), [["tv-updates-status", SERVER]])
        const options = queries[0].options as Record<string, unknown>
        assert.equal(options.staleTime, 5 * 60 * 1000)
        assert.equal(options.retry, false)
        assert.equal(options.refetchOnWindowFocus, true)
        assert.equal(options.refetchIntervalInBackground, false)
        // Every 30 minutes, every 5 seconds while an install runs.
        const interval = options.refetchInterval as (query: unknown) => number
        assert.equal(interval(queries[0]), STATUS_POLL_MS)
        assert.equal(STATUS_POLL_MS, 30 * 60 * 1000)
        view.store.set(tvUpdateInstallAtom, { phase: "installing", requestedAt: 1 })
        await waitFor(() => (view.client.getQueryCache().getAll()[0].options as Record<string, unknown>).refetchInterval !== interval)
        const installingInterval = (view.client.getQueryCache().getAll()[0].options as Record<string, unknown>).refetchInterval as (query: unknown) => number
        assert.equal(installingInterval(queries[0]), INSTALLING_POLL_MS)
        assert.equal(INSTALLING_POLL_MS, 5000)
    } finally {
        view.unmount()
    }
})

test("nothing is asked without a server or on a build without update UI", async () => {
    for (const options of [{ serverUrl: null }, { supported: false }]) {
        const { ports, calls } = fakePorts(options)
        const view = render(() => useTVUpdates(), ports)
        try {
            await settle()
            await settle()
            assert.equal(view.last().data, undefined)
            assert.equal(calls.status, 0)
        } finally {
            view.unmount()
        }
    }
})

test("Install sends the request, shows Installing… and asks for the status again", async () => {
    const { ports, calls } = fakePorts()
    const view = render(() => ({ query: useTVUpdates(), actions: useTVUpdateActions() }), ports)
    try {
        await waitFor(() => !!view.last()?.query.data && view.client.isFetching() === 0)
        view.last().actions.askToInstall()
        await waitFor(() => view.store.get(tvUpdateInstallAtom).phase === "confirm")
        view.last().actions.install()
        // At once, not at the next 5-second poll.
        await waitFor(() => view.store.get(tvUpdateInstallAtom).phase === "installing" && calls.status === 2, 1000)
        assert.equal(calls.install, 1)
    } finally {
        view.unmount()
    }
})

test("a refused or failed install says why", async () => {
    const cases: Array<[Options["install"], string]> = [
        [async () => ({ ok: false, error: "No pending build" }), "No pending build"],
        [() => Promise.reject({ error: "PLAYBACK_ACTIVE: playing", status: 409 }), "Something is playing on this TV. Stop it, then install the update."],
        [() => Promise.reject({ error: "Not found", status: 404 }), "This server doesn't support TV updates"],
    ]
    for (const [install, error] of cases) {
        const { ports } = fakePorts({ install })
        const view = render(() => useTVUpdateActions(), ports)
        try {
            await waitFor(() => view.seen.length > 0)
            view.last().install()
            await waitFor(() => view.store.get(tvUpdateInstallAtom).phase === "failed")
            assert.deepEqual(view.store.get(tvUpdateInstallAtom), { phase: "failed", error })
        } finally {
            view.unmount()
        }
    }
})

test("Skip this build tells the updater, says so and asks for the status again", async () => {
    const cases: Array<[Options["skipBuild"], string]> = [
        [undefined, "info: This build won't be offered again"],
        [async () => ({ ok: false, error: "No pending build" }), "error: No pending build"],
        [() => Promise.reject({ error: "offline" }), "error: offline"],
    ]
    for (const [skipBuild, note] of cases) {
        const { ports, calls, notes } = fakePorts({ skipBuild })
        const view = render(() => ({ query: useTVUpdates(), actions: useTVUpdateActions() }), ports)
        try {
            await waitFor(() => !!view.last()?.query.data && view.client.isFetching() === 0)
            view.last().actions.skipBuild()
            await waitFor(() => calls.status === 2 && !view.last().actions.skipping && view.client.isFetching() === 0, 1000)
            assert.equal(calls.skip, 1)
            assert.deepEqual(notes, [note])
        } finally {
            view.unmount()
        }
    }
})

test("without the provider the hook says what is missing", async () => {
    const errors: unknown[] = []
    const original = console.error
    console.error = () => {}
    try {
        function Probe() {
            useTVUpdates()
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
    assert.match(String(errors[0]), /no TVUpdatesProvider/)
})
