import assert from "node:assert/strict"
import test from "node:test"
import { recordQuietStop, START_STOPPED_STATUS, takeQuietStop } from "../src/features/stream-start/domain/stream-start.ts"

test('a start the server stopped quietly (status "stopped") is taken once, by the start that waited for it', () => {
    assert.equal(START_STOPPED_STATUS, "stopped")
    recordQuietStop(1_000, 7)
    // An earlier start (begun before the one that waits) doesn't count.
    assert.equal(takeQuietStop(30_000, 2_000, 7), false)
    recordQuietStop(1_000, 8)
    assert.equal(takeQuietStop(30_000, 2_000, 7), true)
    // Consumed.
    assert.equal(takeQuietStop(30_000, 2_000, 7), false)
    // Too old.
    recordQuietStop(1_000, 8)
    assert.equal(takeQuietStop(30_000, 40_000, 7), false)
})
