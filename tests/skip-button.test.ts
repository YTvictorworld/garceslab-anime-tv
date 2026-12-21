import assert from "node:assert/strict"
import test from "node:test"
import {
    activeSkipSegment,
    floatingSkipButton,
    PHONE_SKIP_SECONDS,
    phoneSkipShown,
    skipButtonBottom,
    skipSegmentKey,
    type SkipInterval,
} from "../src/features/player/domain/skip-button.ts"

// A 24-minute episode: a cold open, the opening at 1:30-3:00, the ending at 21:40-23:10.
const op: SkipInterval = { startTime: 90, endTime: 180 }
const ed: SkipInterval = { startTime: 1300, endTime: 1390 }

const at = (currentTime: number, autoSkipOpEd = false) => activeSkipSegment({ op, ed, currentTime, autoSkipOpEd })

/** What the TV shows at `currentTime`, with nothing else on screen unless said. */
function shown(currentTime: number, extra: Partial<Parameters<typeof floatingSkipButton>[0]> = {}, autoSkipOpEd = false) {
    const segment = at(currentTime, autoSkipOpEd)
    const interval = segment === "op" ? op : segment === "ed" ? ed : null
    return floatingSkipButton({
        segment,
        segmentKey: segment && interval ? skipSegmentKey("ep-5", segment, interval) : null,
        usedKey: null,
        controlsVisible: false,
        upNextVisible: false,
        blocked: false,
        ...extra,
    })
}

test("the button shows for the whole opening, not only its first 15 seconds", () => {
    assert.equal(shown(89.9), null)
    assert.equal(shown(90), "op")
    assert.equal(shown(106), "op") // past the old 15-second limit
    assert.equal(shown(150), "op")
    assert.equal(shown(179.9), "op")
    // Gone (it fades out) once the opening ends.
    assert.equal(shown(180), null)
    assert.equal(shown(600), null)
})

test("the ending gets a Skip outro button for the whole of it", () => {
    assert.equal(shown(1299), null)
    assert.equal(shown(1300), "ed")
    assert.equal(shown(1380), "ed")
    assert.equal(shown(1390), null)
})

test("with Auto skip OP / ED on, nothing is shown", () => {
    for (const t of [90, 150, 1300, 1380]) {
        assert.equal(at(t, true), null)
        assert.equal(shown(t, {}, true), null)
    }
})

test("Up next wins over Skip outro", () => {
    assert.equal(shown(1320, { upNextVisible: true }), null)
    assert.equal(shown(1320, { upNextVisible: false }), "ed")
})

test("without skip data nothing is shown", () => {
    assert.equal(activeSkipSegment({ op: null, ed: null, currentTime: 120, autoSkipOpEd: false }), null)
    assert.equal(activeSkipSegment({ op: undefined, ed: undefined, currentTime: 1320, autoSkipOpEd: false }), null)
    assert.equal(floatingSkipButton({ segment: null, segmentKey: null, usedKey: null, controlsVisible: false, upNextVisible: false, blocked: false }), null)
    // Broken intervals count as none.
    assert.equal(activeSkipSegment({ op: { startTime: 100, endTime: 100 }, ed: null, currentTime: 100, autoSkipOpEd: false }), null)
    assert.equal(activeSkipSegment({ op: { startTime: 100, endTime: Number.NaN }, ed: null, currentTime: 120, autoSkipOpEd: false }), null)
    assert.equal(activeSkipSegment({ op, ed, currentTime: Number.NaN, autoSkipOpEd: false }), null)
})

test("only the opening or the ending part of an episode shows the button: seeking into and out of the opening", () => {
    // Scrubbing from the cold open into the middle of the opening shows it ...
    assert.equal(shown(30), null)
    assert.equal(shown(140), "op")
    // ... and seeking out of it, either way, takes it away.
    assert.equal(shown(500), null)
    assert.equal(shown(60), null)
})

test("used or dismissed, it stays away for that opening, and comes back after seeking back in", () => {
    const key = skipSegmentKey("ep-5", "op", op)
    assert.equal(shown(120, { usedKey: key }), null)
    // Another segment (the ending), or the same opening of another episode, isn't affected.
    assert.equal(shown(1320, { usedKey: key }), "ed")
    assert.notEqual(skipSegmentKey("ep-6", "op", op), key)
    // The screen clears the used key once the time is out of the segment; then it shows again.
    assert.equal(shown(120, { usedKey: null }), "op")
})

test("it never shows over the controls, a panel, a prompt or a dialog", () => {
    assert.equal(shown(120, { controlsVisible: true }), null)
    assert.equal(shown(120, { blocked: true }), null)
    assert.equal(shown(1320, { blocked: true }), null)
})

test("the button sits above two lines of bottom subtitles", () => {
    // 1080p, default size 48: the text subtitles' two lines end 213 px up (33 margin + 2 × 90).
    const bottom = skipButtonBottom({ screenHeight: 1080, subtitleFontSize: 48 })
    assert.ok(bottom >= 213 + 20, `${bottom}`)
    assert.ok(bottom <= 1080 * 0.3, `${bottom}`)
    // Larger subtitles push it up.
    const large = skipButtonBottom({ screenHeight: 1080, subtitleFontSize: 80 })
    assert.ok(large >= 33 + 2 * 150 + 20, `${large}`)
    // Small subtitles still keep it above where ASS dialogue sits (the bottom 22 %).
    assert.ok(skipButtonBottom({ screenHeight: 1080, subtitleFontSize: 24 }) >= Math.round(1080 * 0.22))
    // 720p scales the same way.
    assert.ok(Math.abs(skipButtonBottom({ screenHeight: 720, subtitleFontSize: 48 }) - bottom * 720 / 1080) <= 1)
    assert.equal(skipButtonBottom({ screenHeight: 0, subtitleFontSize: 48 }), 0)
})

test("the phone keeps its button for the first 15 seconds of the segment only", () => {
    assert.equal(PHONE_SKIP_SECONDS, 15)
    assert.equal(phoneSkipShown(op, 89), false)
    assert.equal(phoneSkipShown(op, 90), true)
    assert.equal(phoneSkipShown(op, 105), true)
    assert.equal(phoneSkipShown(op, 106), false) // the TV's button stays: shown(106) is "op" above
    assert.equal(phoneSkipShown(ed, 1310), true)
    assert.equal(phoneSkipShown(ed, 1380), false)
    assert.equal(phoneSkipShown(null, 100), false)
    assert.equal(phoneSkipShown(op, Number.NaN), false)
})
