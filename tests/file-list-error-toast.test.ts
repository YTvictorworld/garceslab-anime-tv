import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"

// Review of #122: the debrid file list's errors were muted everywhere because the TV's file
// chooser shows them (filePreviewsProblem). The phone's picker sheet doesn't, so muting there
// hid the error completely. This reads the sources (the hook and the sheet can't run here).

const root = path.join(import.meta.dirname, "..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")

test("the file list's error toast is muted only on the TV, whose file chooser shows the problem", () => {
    const hooks = read("src/api/hooks/debrid.hooks.ts")
    const previews = hooks.slice(hooks.indexOf("export function useDebridGetTorrentFilePreviews"))
    const body = previews.slice(0, previews.indexOf("\n}\n"))
    assert.match(body, /muteError: Platform\.isTV,/)
    assert.match(read("src/features/stream-start/presentation/tv-torrent-stream-picker-drawer.tsx"), /filePreviewsProblem/)
})

test("the phone's picker sheet doesn't show the file list's problem, so it needs the toast", () => {
    assert.doesNotMatch(read("src/features/stream-start/presentation/torrent-stream-picker-sheet.tsx"), /filePreviewsProblem/)
})
