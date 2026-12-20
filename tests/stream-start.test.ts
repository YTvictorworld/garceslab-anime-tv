import assert from "node:assert/strict"
import test from "node:test"
import { createStreamStartRegistry, startBlockReason } from "../src/features/stream-start/domain/stream-start.ts"

test("a new start replaces the current one; ending it clears it", () => {
    const starts = createStreamStartRegistry()
    assert.equal(starts.current(), null)
    const first = starts.begin()
    const second = starts.begin()
    assert.ok(second > first)
    assert.equal(starts.isCurrent(first), false)
    assert.equal(starts.isCurrent(second), true)
    // An old start's end doesn't end the new one.
    starts.end(first)
    assert.equal(starts.current(), second)
    starts.end()
    assert.equal(starts.current(), null)
    assert.equal(starts.lastIssued(), second)
})

test("listeners hear begins and ends", () => {
    const starts = createStreamStartRegistry()
    let calls = 0
    const unsubscribe = starts.subscribe(() => calls++)
    starts.begin()
    starts.end()
    starts.end()
    unsubscribe()
    starts.begin()
    assert.equal(calls, 2)
})

test("a start that can't go ahead says why", () => {
    assert.equal(startBlockReason({ hasAniDBEpisode: true, mediaId: 1 }), null)
    assert.match(startBlockReason({ selectionLocked: true }) ?? "", /already starting/)
    assert.match(startBlockReason({ resuming: true }) ?? "", /resumed/)
    assert.match(startBlockReason({ checkingRelease: true }) ?? "", /checking the releases/)
    assert.match(startBlockReason({ hasAniDBEpisode: false, mediaId: 1 }) ?? "", /AniDB/)
    assert.match(startBlockReason({ hasAniDBEpisode: true, mediaId: 0 }) ?? "", /isn't loaded/)
})

test("#120: a late answer of an old start is ignored; superseded and ended starts end quietly", async () => {
    const { startAnswerAction, cancelMayClear } = await import("../src/features/stream-start/domain/stream-start.ts")
    const starts = createStreamStartRegistry()
    const old = starts.begin()
    const current = starts.begin()
    // The old start's late failure or success must not touch the newer start.
    assert.equal(startAnswerAction(starts, old, { error: "No torrents found" }), "ignore")
    assert.equal(startAnswerAction(starts, old), "ignore")
    assert.equal(startAnswerAction(starts, old, { error: "STREAM_START_SUPERSEDED: a newer start on this device replaced this one" }), "ignore")
    // The current start's answers are handled; the server's "replaced" or "session ended" are quiet.
    assert.equal(startAnswerAction(starts, current), "apply")
    assert.equal(startAnswerAction(starts, current, { error: "LANES_FULL: All 3 viewing slots are in use" }), "apply")
    assert.equal(startAnswerAction(starts, current, { error: "STREAM_START_SUPERSEDED: a newer start on this device replaced this one" }), "quiet")
    assert.equal(startAnswerAction(starts, current, new Error("STREAM_START_SESSION_ENDED: this device's viewing session ended before the start finished")), "quiet")
    // A start that already ended (the player opened) is no longer current either.
    starts.end()
    assert.equal(startAnswerAction(starts, current), "ignore")
    assert.equal(startAnswerAction(starts, null), "ignore")

    // A cancel's late answer doesn't clear a start begun after it.
    const cancelled = starts.begin()
    assert.equal(cancelMayClear(starts, cancelled), true)
    starts.begin()
    assert.equal(cancelMayClear(starts, cancelled), false)
    starts.end()
    assert.equal(cancelMayClear(starts, cancelled), true)
})
