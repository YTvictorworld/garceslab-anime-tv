import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import madge from "madge"

// `npm run cycles:check` (run by CI) fails when two source files import each other, directly or
// through other files. These tests lock that the settings in .madgerc find such cycles in
// .ts and .tsx files, type-only imports included, so a new cycle can't slip through.

const config = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", ".madgerc"), "utf8")) as { fileExtensions: string[] }

async function cyclesIn(files: Record<string, string>) {
    const root = mkdtempSync(path.join(tmpdir(), "cycles-"))
    try {
        for (const [name, text] of Object.entries(files)) writeFileSync(path.join(root, name), text)
        const result = await madge(root, { fileExtensions: config.fileExtensions })
        return result.circular()
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
}

test("a .ts and a .tsx file that import each other are a cycle", async () => {
    const cycles = await cyclesIn({
        "a.ts": 'import { b } from "./b"\nexport const a = () => b\n',
        "b.tsx": 'import { a } from "./a"\nexport const b = () => a\n',
    })
    assert.deepEqual(cycles, [["a.ts", "b.tsx"]])
})

test("a type-only import also closes a cycle", async () => {
    const cycles = await cyclesIn({
        "session.ts": 'import { keep } from "./kept"\nexport type Session = { id: string }\nexport const start = keep\n',
        "kept.ts": 'import type { Session } from "./session"\nexport const keep = (s: Session) => s.id\n',
    })
    assert.equal(cycles.length, 1)
})

test("a barrel whose re-exported file imports the barrel is a cycle", async () => {
    const cycles = await cyclesIn({
        "index.ts": 'export { screen } from "./screen"\nexport { button } from "./button"\n',
        "button.ts": "export const button = 1\n",
        "screen.ts": 'import { button } from "./index"\nexport const screen = button\n',
    })
    assert.deepEqual(cycles, [["index.ts", "screen.ts"]])
})

test("files that only import one way are not a cycle", async () => {
    const cycles = await cyclesIn({
        "index.ts": 'export { screen } from "./screen"\nexport { button } from "./button"\n',
        "button.ts": "export const button = 1\n",
        "screen.ts": 'import { button } from "./button"\nexport const screen = button\n',
    })
    assert.deepEqual(cycles, [])
})
