import assert from "node:assert/strict"
import test from "node:test"
import { fileChooserProblem, NO_VIDEO_FILES_MESSAGE } from "../src/features/stream-start/domain/file-chooser-state.ts"

// The server's answers (server docs/features/file-chooser-errors.md), as the TV's SeaError carries them.
const pending = {
    error: "This release isn't cached at the debrid service yet, so its file list couldn't be read in time. Use auto-select or start it without picking a file: the episode's file is chosen once its files are known.",
    errorCode: "FILE_LIST_PENDING",
    retryable: true,
    details: { canStartWithoutFile: true },
    status: 500,
}

test("FILE_LIST_PENDING shows the server's text and offers to play without a file", () => {
    const problem = fileChooserProblem({ isLoading: false, previews: undefined, error: pending })
    assert.deepEqual(problem, { kind: "pending", message: pending.error, canStartWithoutFile: true, retryable: true })
})

test("FILE_LIST_PENDING without canStartWithoutFile offers no Play anyway", () => {
    const problem = fileChooserProblem({ isLoading: false, previews: undefined, error: { ...pending, details: { canStartWithoutFile: false } } })
    assert.equal(problem?.kind, "pending")
    assert.equal(problem?.kind === "pending" && problem.canStartWithoutFile, false)
})

test("an empty list means the release has no video files (regression: it said 'No files found' for every case)", () => {
    assert.deepEqual(fileChooserProblem({ isLoading: false, previews: [], error: null }), { kind: "empty", message: NO_VIDEO_FILES_MESSAGE })
})

test("other codes show their text, with Retry only when retryable", () => {
    const notSignedIn = { error: "The debrid service isn't signed in.", errorCode: "DEBRID_ERROR", retryable: false }
    assert.deepEqual(fileChooserProblem({ isLoading: false, previews: undefined, error: notSignedIn }),
        { kind: "error", message: "The debrid service isn't signed in.", retryable: false })
    const down = { error: "TorBox is down, try again later", errorCode: "DEBRID_ERROR", retryable: true }
    assert.deepEqual(fileChooserProblem({ isLoading: false, previews: undefined, error: down }),
        { kind: "error", message: "The debrid service is down, try again later", retryable: true })
    const invalid = { error: "The release's magnet link couldn't be read", errorCode: "INVALID_TORRENT", retryable: false }
    assert.equal(fileChooserProblem({ isLoading: false, previews: undefined, error: invalid })?.kind, "error")
})

test("an older server's bare text still shows, and Retry stays (it didn't say)", () => {
    const problem = fileChooserProblem({ isLoading: false, previews: undefined, error: { error: "failed to get torrent info" } })
    assert.deepEqual(problem, { kind: "error", message: "failed to get torrent info", retryable: true })
})

test("nothing to say while loading or with files", () => {
    assert.equal(fileChooserProblem({ isLoading: true, previews: undefined, error: pending }), null)
    assert.equal(fileChooserProblem({ isLoading: false, previews: [{ index: 0 }], error: null }), null)
})

test("Retry is disabled with a spinner while the file list is asked for again (review of #122)", async () => {
    const { fileChooserRetry } = await import("../src/features/stream-start/domain/file-chooser-state.ts")
    const pending = { kind: "pending" as const, message: "Not ready", canStartWithoutFile: true, retryable: true }
    assert.equal(fileChooserRetry(pending, false), "ready")
    assert.equal(fileChooserRetry(pending, true), "retrying")
    assert.equal(fileChooserRetry({ kind: "error", message: "No", retryable: false }, false), "hidden")
    assert.equal(fileChooserRetry({ kind: "error", message: "No", retryable: false }, true), "hidden")
    assert.equal(fileChooserRetry({ kind: "empty", message: "None" }, false), "hidden")
})

test("Retry stays focusable while it asks again: busy, presses ignored, never disabled (webOS focus)", async () => {
    const { fileChooserRetryButton, fileChooserRetryPress } = await import("../src/features/stream-start/domain/file-chooser-state.ts")
    assert.deepEqual(fileChooserRetryButton("ready"), { label: "Retry", busy: false })
    assert.deepEqual(fileChooserRetryButton("retrying"), { label: "Retrying...", busy: true })
    let presses = 0
    const onRetry = () => { presses++ }
    fileChooserRetryPress("retrying", onRetry)
    fileChooserRetryPress("hidden", onRetry)
    assert.equal(presses, 0)
    fileChooserRetryPress("ready", onRetry)
    assert.equal(presses, 1)
    fileChooserRetryPress("ready", undefined)
    // The TV drawer's Retry button: no `disabled` (it would drop the focused button's TV focus).
    const { readFileSync } = await import("node:fs")
    const drawer = readFileSync(new URL("../src/features/stream-start/presentation/tv-torrent-stream-picker-drawer.tsx", import.meta.url), "utf8")
    const start = drawer.indexOf("label={fileChooserRetryButton(retry).label}")
    assert.ok(start > 0, "the drawer's Retry button uses fileChooserRetryButton")
    const button = drawer.slice(start, drawer.indexOf("/>", drawer.indexOf("aria-busy", start)))
    assert.doesNotMatch(button, /disabled/)
    assert.match(button, /onPress=\{\(\) => fileChooserRetryPress\(retry, onRetry\)\}/)
    assert.match(button, /aria-busy=\{fileChooserRetryButton\(retry\)\.busy\}/)
})

test("the empty-list text stays true on a server from before #151, where [] can mean 'not ready yet' (review of #122)", () => {
    const problem = fileChooserProblem({ isLoading: false, previews: [], error: null })
    assert.equal(problem?.message, "No video files found in this release yet.")
    assert.doesNotMatch(problem?.message ?? "", /has no video files/)
})
