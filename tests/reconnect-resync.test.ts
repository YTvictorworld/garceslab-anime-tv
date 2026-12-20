import assert from "node:assert/strict"
import test from "node:test"
import { createReconnectTracker, PLANNED_RECONNECT_MAX_MS, RESYNC_MIN_GAP_MS } from "../src/lib/reconnect-resync.ts"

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
    // Later reconnects re-sync too, once the minimum gap has passed (see the flapping test).
    assert.equal(tracker.update(true, { now: Date.now() + RESYNC_MIN_GAP_MS + 1 }), true, "every reconnect re-syncs")
})

test("a flapping connection re-syncs at most once within the minimum gap", () => {
    const tracker = createReconnectTracker()
    let now = 1_000_000
    assert.equal(tracker.update(true, { now }), false)
    let resyncs = 0
    // Drops and comes back every second for 14 s (the provider's first retry is immediate).
    for (let i = 0; i < 14; i++) {
        now += 500
        tracker.update(false, { now })
        now += 500
        if (tracker.update(true, { now })) resyncs++
    }
    assert.equal(resyncs, 1)
    // After the gap, a new outage re-syncs again.
    now += RESYNC_MIN_GAP_MS
    tracker.update(false, { now })
    now += 4_000
    assert.equal(tracker.update(true, { now }), true)
})

test("the app's own reconnect for a new client id doesn't re-sync, unless it turned into an outage", () => {
    const tracker = createReconnectTracker()
    let now = 2_000_000
    assert.equal(tracker.update(true, { now }), false, "first load")
    tracker.update(false, { now: now + 50 })
    assert.equal(tracker.update(true, { now: now + 120, planned: true }), false, "new client id right after the first load")

    now += 60_000
    tracker.update(false, { now })
    assert.equal(tracker.update(true, { now: now + PLANNED_RECONNECT_MAX_MS + 1, planned: true }), true, "the reopened socket took a real outage to come back")
})
