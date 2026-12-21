import assert from "node:assert/strict"
import test from "node:test"
import { hiddenControlsKeyAction } from "../src/features/player/domain/hidden-controls-keys.ts"

const press = 0 as const
const release = 1 as const

function key(eventType: string, keyAction: 0 | 1, web: boolean, skipButtonShown: boolean) {
    return hiddenControlsKeyAction({ eventType, keyAction, web, skipButtonShown })
}

test("webOS: OK on the floating skip button skips and never plays or pauses", () => {
    assert.equal(key("select", release, true, true), "skip")
    assert.equal(key("enter", release, true, true), "skip")
    // The press itself does nothing: one press, one skip.
    assert.equal(key("select", press, true, true), "none")
    for (const keyAction of [press, release]) {
        assert.notEqual(key("select", keyAction, true, true), "toggle-play")
        assert.notEqual(key("enter", keyAction, true, true), "toggle-play")
    }
})

test("webOS: without the button, OK plays and pauses as before", () => {
    assert.equal(key("select", release, true, false), "toggle-play")
    assert.equal(key("enter", release, true, false), "toggle-play")
    assert.equal(key("select", press, true, false), "none")
})

test("webOS: left and right still seek on the press while the button shows", () => {
    for (const shown of [true, false]) {
        assert.equal(key("left", press, true, shown), "seek-back")
        assert.equal(key("right", press, true, shown), "seek-forward")
        assert.equal(key("left", release, true, shown), "none")
        assert.equal(key("right", release, true, shown), "none")
    }
})

test("up and down still show the controls while the button shows", () => {
    for (const web of [true, false]) {
        for (const shown of [true, false]) {
            assert.equal(key("up", release, web, shown), "show-controls")
            assert.equal(key("down", release, web, shown), "show-controls")
            assert.equal(key("up", press, web, shown), "none")
        }
    }
})

test("Android TV / tvOS: OK on the button skips, otherwise it shows the controls; left/right seek on release", () => {
    assert.equal(key("select", release, false, true), "skip")
    assert.equal(key("select", release, false, false), "show-controls")
    assert.equal(key("left", release, false, true), "seek-back")
    assert.equal(key("right", release, false, false), "seek-forward")
    assert.equal(key("left", press, false, true), "none")
})

test("other keys do nothing here (shortcuts and media keys are handled before)", () => {
    for (const type of ["menu", "red", "playPause", "longLeft"]) {
        assert.equal(key(type, release, true, true), "none")
        assert.equal(key(type, release, true, false), "none")
    }
    assert.equal(hiddenControlsKeyAction({ eventType: "select", keyAction: undefined, web: true, skipButtonShown: true }), "none")
})
