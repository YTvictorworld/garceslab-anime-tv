import assert from "node:assert/strict"
import test from "node:test"
import {
    ASK_ON_LEAVE_FROM_RATIO,
    askMarkOnLeave,
    AUTO_COMPLETION_RATIO,
    type CompletionMark,
    createLongPressGuard,
    episodeListAction,
    hasEndingStarted,
    isAlreadyMarked,
    isEpisodeWatched,
    offerMarkOnNextEpisode,
    type PlaybackMarkState,
    progressAfterMarkUnwatched,
    progressAfterMarkWatched,
} from "../src/lib/player/mark-watched.ts"
import { mergeServerPlayerPrefs, pickSyncedPlayerPrefs } from "../src/lib/player/player-prefs-sync.ts"

const DURATION = 1440 // a 24-minute episode
const at = (ratio: number) => DURATION * ratio

function playback(overrides: Partial<PlaybackMarkState> = {}): PlaybackMarkState {
    return {
        currentTime: at(0.5),
        duration: DURATION,
        endingStart: null,
        completion: "idle",
        listProgress: 4,
        episodeNumber: 5,
        markable: true,
        ...overrides,
    }
}

test("thresholds: automatic at 85 %, asking on leave from 70 %", () => {
    assert.equal(AUTO_COMPLETION_RATIO, 0.85)
    assert.equal(ASK_ON_LEAVE_FROM_RATIO, 0.70)
})

test("watched means the list progress reaches the episode", () => {
    const table: [number | null | undefined, number, boolean][] = [
        [null, 1, false],
        [undefined, 1, false],
        [0, 1, false],
        [4, 5, false],
        [5, 5, true],
        [12, 5, true],
        [5, 0, false],
    ]
    for (const [progress, episode, watched] of table) assert.equal(isEpisodeWatched(progress, episode), watched, `${progress} / ${episode}`)
})

test("marking saves N, unmarking saves N - 1 (never below 0)", () => {
    const table: [number, number, number][] = [[1, 1, 0], [5, 5, 4], [12, 12, 11], [0, 0, 0]]
    for (const [episode, watched, unwatched] of table) {
        assert.equal(progressAfterMarkWatched(episode), watched)
        assert.equal(progressAfterMarkUnwatched(episode), unwatched)
    }
})

test("the ending has started: a real ED (second half, at most 3 min before the end), reached", () => {
    const table: [number, number | null | undefined, boolean, string][] = [
        [at(0.95), null, false, "no skip data"],
        [at(0.95), undefined, false, "no skip data"],
        [1300, 1290, true, "inside the ED"],
        [1280, 1290, false, "before the ED"],
        [1300, NaN, false, "bad value"],
        [700, 600, false, "ED in the first half isn't the ending"],
        [1300, 1200, false, "ED 4 min before the end isn't the ending"],
        [1300, 1260, true, "ED exactly 3 min before the end"],
    ]
    for (const [time, edStart, started, why] of table) assert.equal(hasEndingStarted(time, DURATION, edStart), started, why)
    assert.equal(hasEndingStarted(10, 0, 5), false, "no duration")
})

test("already marked: the 85 % save is pending or done, or the list has it", () => {
    const table: [CompletionMark, number | null, boolean][] = [
        ["idle", 4, false],
        ["failed", 4, false],
        ["pending", 4, true],
        ["saved", 4, true],
        ["idle", 5, true],
        ["idle", 9, true],
        ["idle", null, false],
    ]
    for (const [completion, listProgress, marked] of table) {
        assert.equal(isAlreadyMarked({ completion, listProgress, episodeNumber: 5 }), marked, `${completion} / ${listProgress}`)
    }
})

test("next episode before the end offers 'Mark as watched and continue' only below 85 % and unmarked", () => {
    const table: [Partial<PlaybackMarkState>, boolean, string][] = [
        [{ currentTime: at(0.5) }, true, "half way"],
        [{ currentTime: at(0.84) }, true, "just below 85 %"],
        [{ currentTime: at(0.85) }, false, "85 % saves by itself"],
        [{ currentTime: at(0.9) }, false, "past 85 %"],
        [{ completion: "pending" }, false, "save in flight"],
        [{ completion: "saved" }, false, "saved"],
        [{ completion: "failed" }, true, "the save was given up"],
        [{ listProgress: 5 }, false, "already in the list"],
        [{ markable: false }, false, "not an anime episode"],
        [{ duration: 0 }, false, "no duration yet"],
    ]
    for (const [overrides, offered, why] of table) assert.equal(offerMarkOnNextEpisode(playback(overrides)), offered, why)
})

test("leaving asks between 70 % and 85 %, or in the ending, unless marked or turned off", () => {
    const ending = { endingStart: 1290 }
    const table: [Partial<PlaybackMarkState> & { enabled?: boolean }, boolean, string][] = [
        [{ currentTime: at(0.5) }, false, "half way: just leave"],
        [{ currentTime: at(0.69) }, false, "below 70 %"],
        [{ currentTime: at(0.70) }, true, "at 70 %"],
        [{ currentTime: at(0.8) }, true, "80 %"],
        [{ currentTime: at(0.85) }, false, "85 % saves by itself"],
        [{ currentTime: at(0.6), ...ending }, false, "ED not reached"],
        [{ currentTime: 1295, duration: 2000, endingStart: 1290 }, false, "ED that isn't at the end, at 65 %"],
        [{ currentTime: 1260, duration: 1500, endingStart: 1250 }, true, "in the ending at 84 %"],
        [{ currentTime: at(0.8), completion: "saved" }, false, "already saved"],
        [{ currentTime: at(0.8), listProgress: 5 }, false, "already in the list"],
        [{ currentTime: at(0.8), enabled: false }, false, "setting off"],
        [{ currentTime: at(0.8), markable: false }, false, "not an anime episode"],
    ]
    for (const [overrides, asked, why] of table) {
        const { enabled = true, ...rest } = overrides
        assert.equal(askMarkOnLeave({ ...playback(rest), enabled }), asked, why)
    }
})

test("the episode card action: watched -> unwatched and back, with what it does", () => {
    assert.deepEqual(episodeListAction({ episodeNumber: 5, progress: 4, totalEpisodes: 12 }), {
        kind: "watched",
        label: "Mark as watched",
        progress: 5,
        detail: "Progress becomes 5 of 12.",
    })
    assert.deepEqual(episodeListAction({ episodeNumber: 5, progress: 1, totalEpisodes: 12 }), {
        kind: "watched",
        label: "Mark as watched",
        progress: 5,
        detail: "Progress becomes 5 of 12. Episodes 2–4 count as watched too.",
    })
    assert.deepEqual(episodeListAction({ episodeNumber: 5, progress: 5, totalEpisodes: 12 }), {
        kind: "unwatched",
        label: "Mark as unwatched",
        progress: 4,
        detail: "Progress goes back to 4 of 12.",
    })
    assert.deepEqual(episodeListAction({ episodeNumber: 5, progress: 9 }), {
        kind: "unwatched",
        label: "Mark as unwatched",
        progress: 4,
        detail: "Progress goes back to 4. Episodes 6–9 count as unwatched too.",
    })
    // Continue watching: progress unknown, no claim about earlier episodes.
    assert.deepEqual(episodeListAction({ episodeNumber: 5, progress: null, totalEpisodes: 0 }), {
        kind: "watched",
        label: "Mark as watched",
        progress: 5,
        detail: "Progress becomes 5.",
    })
    assert.equal(episodeListAction({ episodeNumber: 0, progress: 3 }), null)
})

test("the press that ends a long press is ignored once, and only soon after", () => {
    let now = 0
    const guard = createLongPressGuard(() => now, 5_000)
    assert.equal(guard.consume(), false, "a plain press")
    guard.arm()
    now = 800
    assert.equal(guard.consume(), true, "the release of the long press")
    assert.equal(guard.consume(), false, "the next press works")
    guard.arm()
    now = 10_000
    assert.equal(guard.consume(), false, "a stale arm doesn't eat a later press")
    guard.arm()
    guard.reset()
    assert.equal(guard.consume(), false)
})

test("'Ask to mark as watched' follows the profile like the other player preferences", () => {
    assert.equal(pickSyncedPlayerPrefs({ askMarkWatchedOnLeave: false, wyzieApiKey: "x" }).askMarkWatchedOnLeave, false)
    assert.equal(pickSyncedPlayerPrefs({ askMarkWatchedOnLeave: "no" }).askMarkWatchedOnLeave, undefined)
    assert.equal(mergeServerPlayerPrefs({ askMarkWatchedOnLeave: true }, { askMarkWatchedOnLeave: false }).askMarkWatchedOnLeave, false)
    assert.equal(mergeServerPlayerPrefs({ askMarkWatchedOnLeave: true }, {}).askMarkWatchedOnLeave, true, "default on")
})
