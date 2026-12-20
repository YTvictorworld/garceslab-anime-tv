import assert from "node:assert/strict"
import test from "node:test"
import { type CountdownTimers, createUpNextCountdown } from "../src/features/player/domain/up-next-countdown.ts"

/** A fake clock: `advance(ms)` fires the timeouts that are due. */
function fakeTimers() {
    let now = 0
    let nextId = 1
    const pending = new Map<number, { at: number; callback: () => void }>()
    const timers: CountdownTimers = {
        setTimeout: (callback, ms) => {
            const id = nextId++
            pending.set(id, { at: now + ms, callback })
            return id
        },
        clearTimeout: handle => {
            pending.delete(handle as number)
        },
    }
    const advance = (ms: number) => {
        const end = now + ms
        for (;;) {
            const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
            if (!due) break
            pending.delete(due[0])
            now = due[1].at
            due[1].callback()
        }
        now = end
    }
    return { timers, advance }
}

test("the countdown goes down while the player keeps re-rendering, and plays the next episode at 0 (#94)", () => {
    const clock = fakeTimers()
    const countdown = createUpNextCountdown(clock.timers)
    const seen: number[] = []
    countdown.setOnChange(state => {
        if (state) seen.push(state.remaining)
    })
    let played = 0
    let playedBy = ""

    countdown.start(15)
    // The player renders every 250 ms while the video plays: a new "play next" function each
    // time, and the start effect runs again (it must not restart a running countdown).
    for (let render = 0; render < 15 * 4; render++) {
        const name = `render-${render}`
        countdown.setOnDone(() => {
            played++
            playedBy = name
        })
        countdown.start(15)
        clock.advance(250)
    }

    assert.deepEqual(seen, [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    assert.equal(played, 1)
    assert.equal(playedBy, "render-59", "the latest function plays the next episode")
    assert.equal(countdown.state(), null)
})

test("stopping it (Watch credits, Back) never plays the next episode", () => {
    const clock = fakeTimers()
    const countdown = createUpNextCountdown(clock.timers)
    let played = 0
    countdown.setOnDone(() => played++)
    countdown.start(5)
    clock.advance(2000)
    assert.equal(countdown.state()?.remaining, 3)
    countdown.stop()
    clock.advance(10_000)
    assert.equal(played, 0)
    assert.equal(countdown.state(), null)
    // It can start again afterwards, from the top.
    countdown.start(5)
    assert.equal(countdown.state()?.remaining, 5)
})
