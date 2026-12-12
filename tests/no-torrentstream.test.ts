import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import test from "node:test"

// The server's own torrent streaming (from peers, "torrentstream") is parked: its routes answer
// 501. The app streams through debrid only, so no code may call a torrentstream route, not the
// player and not anything it imports. These tests read the source, as the player can't run here.

const root = path.join(import.meta.dirname, "..")
const generatedDir = path.join(root, "src", "api", "generated")

/** The torrentstream routes' paths and keys, read from the generated endpoints. */
function torrentstreamRoutes() {
    const text = readFileSync(path.join(generatedDir, "endpoints.ts"), "utf8")
    const start = text.indexOf("    TORRENTSTREAM: {")
    assert.ok(start >= 0, "the generated endpoints have a TORRENTSTREAM group")
    const end = text.indexOf("\n    },\n", start)
    const block = text.slice(start, end)
    const endpoints = [...block.matchAll(/endpoint: "([^"]+)"/g)].map(match => match[1])
    const keys = [...block.matchAll(/key: "([^"]+)"/g)].map(match => match[1])
    return { endpoints, keys }
}

/** What in `text` reaches a torrentstream route: the endpoints group, a route path or key, the old hooks. */
function torrentstreamUses(text: string, routes = torrentstreamRoutes()) {
    const found: string[] = []
    if (text.includes("API_ENDPOINTS.TORRENTSTREAM")) found.push("API_ENDPOINTS.TORRENTSTREAM")
    if (text.includes("/api/v1/torrentstream")) found.push("/api/v1/torrentstream")
    if (/hooks\/torrentstream\.hooks/.test(text)) found.push("torrentstream.hooks")
    for (const key of routes.keys) if (text.includes(key)) found.push(key)
    for (const endpoint of routes.endpoints) if (text.includes(endpoint)) found.push(endpoint)
    return found
}

const EXTENSIONS = [".web.ts", ".web.tsx", ".ts", ".tsx", "/index.web.ts", "/index.web.tsx", "/index.ts", "/index.tsx"]

function resolveImport(from: string, specifier: string): string | null {
    let base: string
    if (specifier.startsWith("@/app/")) base = path.join(root, "app", specifier.slice("@/app/".length))
    else if (specifier.startsWith("@/")) base = path.join(root, "src", specifier.slice(2))
    else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier)
    else return null
    if (existsSync(base) && statSync(base).isFile()) return base
    for (const extension of EXTENSIONS) {
        if (existsSync(base + extension)) return base + extension
    }
    return null
}

/** `entry` and every source file it imports, directly or through others (packages left out). */
function importTree(entry: string) {
    const seen = new Set<string>()
    const pending = [entry]
    while (pending.length > 0) {
        const file = pending.pop()!
        if (seen.has(file) || file.startsWith(generatedDir)) continue
        seen.add(file)
        const text = readFileSync(file, "utf8")
        for (const match of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
            const resolved = resolveImport(file, match[1])
            if (resolved) pending.push(resolved)
        }
    }
    return [...seen]
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
        const full = path.join(dir, item.name)
        if (item.isDirectory()) return full === generatedDir ? [] : sourceFiles(full)
        return /\.(ts|tsx)$/.test(item.name) ? [full] : []
    })
}

function usesIn(files: string[]) {
    const routes = torrentstreamRoutes()
    return files.flatMap((file) => {
        const found = torrentstreamUses(readFileSync(file, "utf8"), routes)
        return found.length > 0 ? [`${path.relative(root, file)}: ${found.join(", ")}`] : []
    })
}

test("the torrentstream routes are read from the generated endpoints", () => {
    const routes = torrentstreamRoutes()
    assert.ok(routes.endpoints.includes("/api/v1/torrentstream/stop"))
    assert.ok(routes.endpoints.includes("/api/v1/torrentstream/drop"))
    assert.ok(routes.endpoints.includes("/api/v1/torrentstream/start"))
    assert.ok(routes.endpoints.includes("/api/v1/torrentstream/settings"))
    assert.equal(routes.keys.length, routes.endpoints.length)
})

test("a call to a torrentstream route is found", () => {
    assert.deepEqual(torrentstreamUses("const e = API_ENDPOINTS.TORRENTSTREAM.TorrentstreamStopStream"), ["API_ENDPOINTS.TORRENTSTREAM"])
    assert.deepEqual(torrentstreamUses('import { useTorrentstreamStopStream } from "@/api/hooks/torrentstream.hooks"'), ["torrentstream.hooks"])
    assert.ok(torrentstreamUses('fetch(server + "/api/v1/torrentstream/drop")').includes("/api/v1/torrentstream/drop"))
    assert.deepEqual(torrentstreamUses('const e = API_ENDPOINTS.DEBRID.DebridCancelStream; const view = "torrentstream"'), [])
})

test("the player and everything it imports call no torrentstream route", () => {
    const player = path.join(root, "app", "(app)", "(media)", "player.tsx")
    const files = importTree(player)
    // The tree really is followed: the player starts the next episode with the stream controller.
    assert.ok(files.some(file => file.endsWith("use-torrent-stream-controller.ts")), "the import tree reaches the stream controller")
    assert.deepEqual(usesIn(files), [])
})

test("no screen or module of the app calls a torrentstream route", () => {
    const files = [...sourceFiles(path.join(root, "app")), ...sourceFiles(path.join(root, "src"))]
    assert.deepEqual(usesIn(files), [])
})
