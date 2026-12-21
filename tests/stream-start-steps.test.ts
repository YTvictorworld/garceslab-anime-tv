import assert from "node:assert/strict"
import test from "node:test"
import { STREAM_START_STEP_LABELS, streamStartStepLabel } from "../src/features/stream-start/domain/stream-start-steps.ts"

test("the server's steps read as generic step names", () => {
    assert.equal(streamStartStepLabel("Selecting best torrent...", "downloading"), STREAM_START_STEP_LABELS.searching)
    assert.equal(streamStartStepLabel("Analyzing selected torrent...", "downloading"), STREAM_START_STEP_LABELS.adding)
    assert.equal(streamStartStepLabel("Adding torrent...", "downloading"), STREAM_START_STEP_LABELS.adding)
    assert.equal(streamStartStepLabel("Downloading torrent...", "downloading"), "Downloading...")
    assert.equal(streamStartStepLabel("Downloading torrent: 45%", "downloading"), "Downloading... 45%")
    assert.equal(streamStartStepLabel("Downloading… 37%", "downloading"), "Downloading... 37%")
    assert.equal(streamStartStepLabel("Awaiting stream: 80%"), "Downloading... 80%")
    assert.equal(streamStartStepLabel("Checking stream file...", "downloading"), STREAM_START_STEP_LABELS.preparing)
    assert.equal(streamStartStepLabel("Ready to stream the file", "ready"), STREAM_START_STEP_LABELS.starting)
    assert.equal(streamStartStepLabel("External player link sent", "ready"), STREAM_START_STEP_LABELS.starting)
    assert.equal(streamStartStepLabel("", "ready"), STREAM_START_STEP_LABELS.starting)
    assert.equal(streamStartStepLabel("Stream started", "started"), STREAM_START_STEP_LABELS.starting)
})

test("the TV's own first messages use the same names", () => {
    assert.equal(streamStartStepLabel("Preparing selected file..."), STREAM_START_STEP_LABELS.preparing)
    assert.equal(streamStartStepLabel("Selecting best torrent..."), STREAM_START_STEP_LABELS.searching)
    assert.equal(streamStartStepLabel(null), STREAM_START_STEP_LABELS.preparing)
})

test("texts that say more keep their words, with three periods for the ellipsis glyph, and never a provider name", () => {
    assert.equal(streamStartStepLabel("Downloading the Spanish release… 40%", "downloading"), "Downloading the Spanish release... 40%")
    assert.equal(streamStartStepLabel("Spanish release not ready, starting another release…"), "Spanish release not ready, starting another release...")
    assert.equal(streamStartStepLabel("Waiting for the release's files…"), "Waiting for the release's files...")
    assert.equal(streamStartStepLabel("Downloading in TorBox… 12%"), "Downloading... 12%")
    assert.equal(streamStartStepLabel("Waiting for TorBox to cache the release"), "Waiting for the debrid service to cache the release")
    for (const message of ["TorBox: queued", "Real-Debrid is slow", "Torbox busy"]) {
        assert.doesNotMatch(streamStartStepLabel(message), /torbox|real-debrid/i)
    }
})
