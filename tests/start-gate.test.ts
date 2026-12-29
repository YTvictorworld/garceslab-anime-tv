import assert from "node:assert/strict"
import test from "node:test"
import { createStartGate, START_GATE_MAX_WAIT_MS, START_SILENCE_MS, startIsSilent } from "../src/shared/utils/start-gate.ts"

async function settle() {
    for (let i = 0; i < 10; i++) await Promise.resolve()
}

/**
 * Regression (#127): "Retry via server" after a failed direct play spun forever. Leaving the
 * failed episode ended its viewer session (manual tracking's cancel) at the same moment the
 * retry's start went out, and the server cancelled the start with the session. The start now
 * waits for the ending request first.
 */
test("regression: a start waits for the viewer session the player just ended", async () => {
    const gate = createStartGate()
    const order: string[] = []
    let answer!: () => void
    gate.hold(new Promise<void>((resolve) => {
        answer = () => {
            order.push("viewer session ended")
            resolve()
        }
    }))
    void gate.whenClear().then(() => order.push("start sent"))
    await settle()
    assert.deepEqual(order, [])
    answer()
    await settle()
    assert.deepEqual(order, ["viewer session ended", "start sent"])
    assert.equal(gate.pending(), 0)
})

test("a failed ending request doesn't hold the start; nothing held: the start goes at once", async () => {
    const gate = createStartGate()
    gate.hold(Promise.reject(new Error("offline")))
    let sent = false
    await gate.whenClear().then(() => {
        sent = true
    })
    assert.equal(sent, true)
    let again = false
    await gate.whenClear().then(() => {
        again = true
    })
    assert.equal(again, true)
})

test("a request that hangs holds the start for 5 s at most", async () => {
    const timers: { fn: () => void; ms: number }[] = []
    const gate = createStartGate({ setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => {} })
    gate.hold(new Promise(() => {}))
    let sent = false
    void gate.whenClear().then(() => {
        sent = true
    })
    await settle()
    assert.equal(sent, false)
    assert.deepEqual(timers.map(t => t.ms), [START_GATE_MAX_WAIT_MS])
    timers[0].fn()
    await settle()
    assert.equal(sent, true)
})

test("a start that hears nothing from the server for 90 s counts as failed", () => {
    assert.equal(START_SILENCE_MS, 90_000)
    assert.equal(startIsSilent(0, 89_999), false)
    assert.equal(startIsSilent(0, 90_000), true)
})

test("regression: a quiet stop is the start in flight's only when the ending request settled after that start went out", async () => {
    const { stoppedMayBeCurrentStart } = await import("../src/shared/utils/start-gate.ts")
    let clock = 1_000
    const gate = createStartGate({ now: () => clock })
    let answer!: () => void
    gate.hold(new Promise<void>((resolve) => {
        answer = resolve
    }))
    // The start waited for the ending request, which settled before it went out: an earlier start's stop.
    clock = 2_000
    answer()
    await settle()
    clock = 2_100
    gate.noteStartSent()
    assert.equal(stoppedMayBeCurrentStart(gate), false)
    // The wait was cut at its cap: the start went out first, the ending request settled later.
    let late!: () => void
    gate.hold(new Promise<void>((resolve) => {
        late = resolve
    }))
    clock = 3_000
    gate.noteStartSent()
    clock = 4_000
    late()
    await settle()
    assert.equal(stoppedMayBeCurrentStart(gate), true)
})

test("the gate's clock is the monotonic one by default (a TV's wall clock can jump back at power-on)", () => {
    const gate = createStartGate()
    const before = performance.now()
    gate.noteStartSent()
    assert.ok(gate.lastStartSentAt() >= before && gate.lastStartSentAt() <= performance.now())
})
