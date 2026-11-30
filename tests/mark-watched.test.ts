import assert from "node:assert/strict"
import test from "node:test"
import {
    ASK_ON_LEAVE_FROM_RATIO,
    askMarkOnLeave,
    AUTO_COMPLETION_RATIO,
    type CompletionMark,
    cardOkAction,
    episodeListAction,
    hasEndingStarted,
    isAlreadyMarked,
    isEpisodeWatched,
    offerMarkOnNextEpisode,
    type PlaybackMarkState,
    progressAfterMarkUnwatched,
    progressAfterMarkWatched,
    watchedEyeLook,
    watchedEyeToggle,
} from "../src/lib/player/mark-watched.ts"
import {
    EPISODE_CARD_WIDTH,
    EPISODE_GRID_GAP,
    episodeCardRect,
    type LayoutRect,
    watchedEyeIconRect,
    watchedEyeRect,
} from "../src/components/tv/tv-watched-eye-layout.ts"
import { type Direction, rankCandidates } from "../src/lib/webos/spatial-navigation.ts"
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

test("the eye shows the state and says what a press does", () => {
    const table: [number, number | null, boolean, number, string, string | null][] = [
        // episode, list progress, shows watched, saves, label, toast
        [7, 6, false, 7, "Mark episode 7 as watched", null],
        [7, 0, false, 7, "Mark episode 7 as watched", "Marked 1–7 as watched"],
        [7, null, false, 7, "Mark episode 7 as watched", "Marked 1–7 as watched"],
        [7, 3, false, 7, "Mark episode 7 as watched", "Marked 4–7 as watched"],
        [1, 0, false, 1, "Mark episode 1 as watched", null],
        [7, 7, true, 6, "Mark episode 7 as unwatched", null],
        [7, 12, true, 6, "Mark episode 7 as unwatched", "Episode 7 and later marked unwatched (progress 6)"],
        [1, 1, true, 0, "Mark episode 1 as unwatched", null],
        [1, 28, true, 0, "Mark episode 1 as unwatched", "Episode 1 and later marked unwatched (progress 0)"],
    ]
    for (const [episode, progress, watched, saves, label, toast] of table) {
        assert.deepEqual(watchedEyeToggle(episode, progress), { watched, nextProgress: saves, label, toast }, `episode ${episode}, progress ${progress}`)
    }
})

test("the eye's look follows the state", () => {
    assert.deepEqual(watchedEyeLook(true), { icon: "eye", dimmed: false })
    assert.deepEqual(watchedEyeLook(false), { icon: "eye-off-outline", dimmed: true })
    assert.deepEqual(watchedEyeLook(watchedEyeToggle(3, 5).watched), { icon: "eye", dimmed: false })
    assert.deepEqual(watchedEyeLook(watchedEyeToggle(6, 5).watched), { icon: "eye-off-outline", dimmed: true })
})

test("pressing the eye twice puts the progress back when only that episode changed", () => {
    const first = watchedEyeToggle(5, 4)
    const second = watchedEyeToggle(5, first.nextProgress)
    assert.equal(first.watched, false)
    assert.equal(second.watched, true)
    assert.equal(second.nextProgress, 4)
})

/** The D-pad target from `from`, with the focus engine's own ranking. */
function move(from: LayoutRect, direction: Direction, elements: { name: string; rect: LayoutRect }[]) {
    const nodes = elements.map(e => ({ name: e.name, getBoundingClientRect: () => ({ ...e.rect }) }))
    const ranked = rankCandidates(from, nodes as unknown as Element[], direction)
    return (ranked[0]?.element as unknown as { name: string } | undefined)?.name ?? null
}

test("D-pad: Right from an episode goes to its eye, Left back, Right again to the next episode", () => {
    // One grid row of four cards and a second row, as on the anime page.
    const step = EPISODE_CARD_WIDTH + EPISODE_GRID_GAP
    const rowTop = [0, 340]
    const elements: { name: string; rect: LayoutRect }[] = []
    for (const [row, top] of rowTop.entries()) {
        for (let col = 0; col < 4; col++) {
            const n = row * 4 + col + 1
            elements.push({ name: `card${n}`, rect: episodeCardRect(64 + col * step, top) })
            elements.push({ name: `eye${n}`, rect: watchedEyeRect(64 + col * step, top) })
        }
    }
    const rect = (name: string) => elements.find(e => e.name === name)!.rect
    const others = (name: string) => elements.filter(e => e.name !== name)
    // A focused card is scaled up, so it is wider than at rest.
    const focusedCard = (n: number) => episodeCardRect(64 + ((n - 1) % 4) * step, rowTop[Math.floor((n - 1) / 4)], true)

    const table: [string, LayoutRect, Direction, string][] = [
        ["card1", focusedCard(1), "right", "eye1"],
        ["card4", focusedCard(4), "right", "eye4"],
        ["eye1", rect("eye1"), "left", "card1"],
        ["eye1", rect("eye1"), "right", "card2"],
        ["eye4", rect("eye4"), "left", "card4"],
        ["card2", focusedCard(2), "left", "eye1"],
        ["card1", focusedCard(1), "down", "card5"],
        // Up / Down leave the eye for the row above / below, like from the episode.
        ["eye1", rect("eye1"), "down", "card5"],
        ["eye5", rect("eye5"), "up", "card1"],
    ]
    for (const [name, from, direction, expected] of table) {
        assert.equal(move(from, direction, others(name)), expected, `${direction} from ${name}`)
    }
    // The button stays inside the gap: it never overlaps the next card.
    assert.ok(rect("eye1").right < rect("card2").left)
    // The visible eye is inside its own card, so it reads as that episode's.
    const icon = watchedEyeIconRect(64, 0)
    assert.ok(icon.left > rect("card1").left && icon.right < rect("card1").right)
})

test("OK on a Continue watching card: a tap plays it, a hold (any key repeat) opens its actions", () => {
    const table: [number, "press" | "actions"][] = [[0, "press"], [1, "actions"], [8, "actions"]]
    for (const [repeats, action] of table) assert.equal(cardOkAction(repeats), action, `${repeats} repeats`)
})

test("'Ask to mark as watched' follows the profile like the other player preferences", () => {
    assert.equal(pickSyncedPlayerPrefs({ askMarkWatchedOnLeave: false, wyzieApiKey: "x" }).askMarkWatchedOnLeave, false)
    assert.equal(pickSyncedPlayerPrefs({ askMarkWatchedOnLeave: "no" }).askMarkWatchedOnLeave, undefined)
    assert.equal(mergeServerPlayerPrefs({ askMarkWatchedOnLeave: true }, { askMarkWatchedOnLeave: false }).askMarkWatchedOnLeave, false)
    assert.equal(mergeServerPlayerPrefs({ askMarkWatchedOnLeave: true }, {}).askMarkWatchedOnLeave, true, "default on")
})
