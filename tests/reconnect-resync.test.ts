import assert from "node:assert/strict"
import test from "node:test"
import { createReconnectTracker } from "../src/lib/reconnect-resync.ts"

test("#121: a forced disconnect and reconnect asks for a re-sync, the first connection doesn't", () => {
    const tracker = createReconnectTracker()
    assert.equal(tracker.update(false), false, "not connected yet")
    assert.equal(tracker.update(true), false, "the first connection loads everything anyway")
    assert.equal(tracker.update(true), false, "no change")
    assert.equal(tracker.update(false), false, "dropped")
    assert.equal(tracker.update(false), false, "still down (retries)")
    assert.equal(tracker.update(true), true, "back: refresh what was missed")
    assert.equal(tracker.update(true), false, "only once per reconnect")
    assert.equal(tracker.update(false), false)
    assert.equal(tracker.update(true), true, "every reconnect re-syncs")
})
