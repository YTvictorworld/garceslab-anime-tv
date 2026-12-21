import assert from "node:assert/strict"
import test from "node:test"
import {
    UP_NEXT_COUNTDOWN_SECONDS,
    UP_NEXT_END_COUNTDOWN_SECONDS,
    UP_NEXT_FALLBACK_LEAD_SECONDS,
    UP_NEXT_LEAD_SECONDS,
    upNextAllowed,
    upNextCountdownSeconds,
    upNextStage,
} from "../src/features/player/domain/up-next.ts"

const duration = 1420

test("nothing during the episode", () => {
    assert.equal(upNextStage({ currentTime: 600, duration, eofReached: false }), null)
    assert.equal(upNextStage({ currentTime: 0, duration, eofReached: false }), null)
    assert.equal(upNextStage({ currentTime: 100, duration: 0, eofReached: false }), null)
})

test("without skip data or chapters, the card comes up in the last 90 seconds", () => {
    assert.equal(upNextStage({ currentTime: duration - UP_NEXT_FALLBACK_LEAD_SECONDS - 1, duration, eofReached: false }), null)
    assert.equal(upNextStage({ currentTime: duration - UP_NEXT_FALLBACK_LEAD_SECONDS, duration, eofReached: false }), "early")
    assert.equal(upNextStage({ currentTime: duration - 60, duration, eofReached: false, outroStart: Number.NaN }), "early")
})

test("the card comes up when the ending starts", () => {
    const outroStart = duration - 150
    assert.equal(upNextStage({ currentTime: outroStart - 1, duration, eofReached: false, outroStart }), null)
    assert.equal(upNextStage({ currentTime: outroStart, duration, eofReached: false, outroStart }), "early")
})

test("a known ending that starts late wins over the 90-second rule, up to the last 20 seconds", () => {
    const outroStart = duration - 45
    assert.equal(upNextStage({ currentTime: duration - 80, duration, eofReached: false, outroStart }), null)
    assert.equal(upNextStage({ currentTime: outroStart, duration, eofReached: false, outroStart }), "early")
    const lateOutro = duration - 10
    assert.equal(upNextStage({ currentTime: duration - UP_NEXT_LEAD_SECONDS, duration, eofReached: false, outroStart: lateOutro }), "early")
})

test("an ending far from the end, or in the first half, falls back to the 90-second rule", () => {
    const outroStart = duration - 400
    assert.equal(upNextStage({ currentTime: outroStart + 5, duration, eofReached: false, outroStart }), null)
    assert.equal(upNextStage({ currentTime: duration - 90, duration, eofReached: false, outroStart }), "early")
    assert.equal(upNextStage({ currentTime: 200, duration: 300, eofReached: false, outroStart: 100 }), null)
})

test("never during the opening", () => {
    // A short file whose opening runs past half of it.
    assert.equal(upNextStage({ currentTime: 200, duration: 260, eofReached: false, openingEnd: 230 }), null)
    assert.equal(upNextStage({ currentTime: 230, duration: 260, eofReached: false, openingEnd: 230 }), "early")
    // Never in the first half, so never in a normal opening either.
    assert.equal(upNextStage({ currentTime: 50, duration, eofReached: false, openingEnd: 100, outroStart: 40 }), null)
})

test("after Watch credits it waits for the end, and comes back there", () => {
    assert.equal(upNextStage({ currentTime: duration - 5, duration, eofReached: false, outroStart: duration - 90, dismissedEarly: true }), null)
    assert.equal(upNextStage({ currentTime: duration - 60, duration, eofReached: false, dismissedEarly: true }), null)
    assert.equal(upNextStage({ currentTime: duration, duration, eofReached: true, dismissedEarly: true }), "end")
})

test("an end that comes too early (a broken file) doesn't count", () => {
    assert.equal(upNextStage({ currentTime: 300, duration, eofReached: true }), null)
})

const allowed = {
    autoNextEnabled: true,
    canAutoAdvance: true,
    paused: false,
    eofReached: false,
    isPiPActive: false,
    triggered: false,
    dismissedForGood: false,
}

test("the card runs only with auto next on and a next episode to play", () => {
    assert.equal(upNextAllowed(allowed), true)
    assert.equal(upNextAllowed({ ...allowed, autoNextEnabled: false }), false)
    assert.equal(upNextAllowed({ ...allowed, canAutoAdvance: false }), false, "an airing show's next episode hasn't aired")
    assert.equal(upNextAllowed({ ...allowed, isPiPActive: true }), false)
})

test("never again after Cancel, or once the next episode played", () => {
    assert.equal(upNextAllowed({ ...allowed, dismissedForGood: true }), false)
    assert.equal(upNextAllowed({ ...allowed, dismissedForGood: true, eofReached: true, paused: true }), false)
    assert.equal(upNextAllowed({ ...allowed, triggered: true }), false)
})

test("a pause hides it, the end of the file (reported as paused) doesn't", () => {
    assert.equal(upNextAllowed({ ...allowed, paused: true }), false)
    assert.equal(upNextAllowed({ ...allowed, paused: true, eofReached: true }), true)
})

test("countdown lengths", () => {
    assert.equal(upNextCountdownSeconds("early"), UP_NEXT_COUNTDOWN_SECONDS)
    assert.equal(upNextCountdownSeconds("end"), UP_NEXT_END_COUNTDOWN_SECONDS)
    assert.ok(UP_NEXT_COUNTDOWN_SECONDS < UP_NEXT_LEAD_SECONDS, "the countdown ends before the episode does when the card comes up late")
})
