import assert from "node:assert/strict"
import test from "node:test"
import {
    AUTO_COMPLETION_RATIO,
    autoCompletionDue,
    type CompletionMark,
    cardOkAction,
    completionLogReason,
    completionPoint,
    completionReason,
    ENDING_MIN_RATIO,
    episodeListAction,
    hasReachedCompletion,
    isAlreadyMarked,
    isEpisodeWatched,
    MARK_PROMPT_DEFAULT_FOCUS,
    offerMarkOnNextEpisode,
    type PlaybackMarkState,
    type PlayerEyeState,
    playerEyeLabels,
    playerEyeProgress,
    playerEyeRollback,
    playerEyeStart,
    playerEyeToggle,
    playerEyeVisible,
    progressAfterMarkUnwatched,
    progressAfterMarkWatched,
    trustedEndingStart,
    type UserWatchedChoice,
    watchedEyeLook,
    watchedEyeToggle,
} from "../src/features/player/domain/mark-watched.ts"
import { createCompletionSaveQueue, type PendingCompletionSave } from "../src/features/player/domain/completion-save-queue.ts"
import {
    EPISODE_CARD_WIDTH,
    EPISODE_GRID_GAP,
    episodeCardRect,
    type LayoutRect,
    watchedEyeIconRect,
    watchedEyeRect,
} from "../src/components/tv/tv-watched-eye-layout.ts"
import { type Direction, rankCandidates, satellitePlan } from "../src/lib/webos/spatial-navigation.ts"
import { pickSyncedPlayerPrefs } from "../src/features/player/domain/player-prefs-sync.ts"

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

test("thresholds: the credits (last 30 % only) or 85 %, whichever comes first", () => {
    assert.equal(AUTO_COMPLETION_RATIO, 0.85)
    assert.equal(ENDING_MIN_RATIO, 0.70)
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

// One Piece 1130 on the owner's TV: 1415.8 s, left at 1118 s (79 %), credits a few minutes later.
const OP_DURATION = 1415.8
const OP_CREDITS = 1300 // after 85 % (1203.4 s)
const EARLY_CREDITS = 1100 // a long ending: 78 %, before 85 %
const OP_85 = OP_DURATION * 0.85

test("completion point: the credits start or 85 %, whichever comes first", () => {
    const table: [number, number | null | undefined, number, string][] = [
        [DURATION, null, DURATION * 0.85, "no skip data: 85 %"],
        [DURATION, undefined, DURATION * 0.85, "no skip data: 85 %"],
        [DURATION, NaN, DURATION * 0.85, "bad value"],
        [DURATION, 1290, DURATION * 0.85, "ED at 90 %: 85 % comes first"],
        [DURATION, at(0.75), at(0.75), "ED at 75 % (a long ending): the credits come first"],
        [DURATION, at(0.70), at(0.70), "exactly 70 %: trusted"],
        [DURATION, at(0.69), DURATION * 0.85, "a mid-episode 'ending' (recap, eyecatch, wrong AniSkip cut): ignored"],
        [DURATION, 300, DURATION * 0.85, "an ED in the first half: ignored"],
        [DURATION, DURATION, DURATION * 0.85, "at the very end: not an ending"],
        [DURATION, DURATION + 30, DURATION * 0.85, "past the end (times for a longer cut): ignored"],
        [OP_DURATION, OP_CREDITS, OP_85, "One Piece, credits at 92 %: 85 % first"],
        [OP_DURATION, EARLY_CREDITS, EARLY_CREDITS, "credits at 78 %: the credits first"],
    ]
    for (const [duration, ending, point, why] of table) assert.equal(completionPoint(duration, ending), point, why)
    assert.equal(trustedEndingStart(0, 10), null, "no duration")
})

test("the debug line says which point fired", () => {
    assert.equal(completionLogReason(1100, OP_DURATION, EARLY_CREDITS), "credits reached at 1100 s (78%)")
    assert.equal(completionLogReason(1204, OP_DURATION, OP_CREDITS), "85% reached at 1204 s")
    assert.equal(completionLogReason(1204, OP_DURATION, null), "85% reached at 1204 s")
    assert.deepEqual(completionReason(OP_DURATION, EARLY_CREDITS), { kind: "credits", at: EARLY_CREDITS })
    assert.deepEqual(completionReason(OP_DURATION, 600), { kind: "85%", at: OP_85 }, "wrong mid-episode ending")
})

test("watched at the credits or 85 %, whichever comes first; before both, never", () => {
    const table: [number, number | null, boolean, string][] = [
        [1118, OP_CREDITS, false, "79 %, before 85 % and the credits: not watched"],
        [1203, OP_CREDITS, false, "just below 85 %"],
        [1204, OP_CREDITS, true, "85 % before the credits: watched"],
        [OP_CREDITS - 30, OP_CREDITS, true, "30 s before the credits but past 85 %: already watched"],
        [1050, EARLY_CREDITS, false, "before credits that start at 78 %"],
        [EARLY_CREDITS, EARLY_CREDITS, true, "credits before 85 %: watched at the credits"],
        [1118, null, false, "79 %, ending unknown"],
        [1204, null, true, "ending unknown: 85 %"],
        [1118, 900, false, "a wrong 'ending' at 64 % is ignored: 79 % stays unwatched"],
        [1204, 900, true, "... and 85 % applies"],
    ]
    for (const [time, ending, reached, why] of table) assert.equal(hasReachedCompletion(time, OP_DURATION, ending), reached, why)
    assert.equal(hasReachedCompletion(100, 0, null), false, "no duration")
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

test("next episode offers 'Mark as watched and continue' only before both the credits and 85 %, and unmarked", () => {
    const table: [Partial<PlaybackMarkState>, boolean, string][] = [
        [{ currentTime: at(0.5) }, true, "half way"],
        [{ currentTime: at(0.84) }, true, "just below 85 %"],
        [{ currentTime: at(0.85) }, false, "85 % saves by itself"],
        [{ currentTime: at(0.9) }, false, "past 85 %"],
        [{ currentTime: at(0.88), endingStart: 1350 }, false, "88 %, before the credits: already saved at 85 %"],
        [{ currentTime: at(0.8), endingStart: 1350 }, true, "80 %, before both"],
        [{ currentTime: at(0.8), endingStart: at(0.75) }, false, "a long ending already started"],
        [{ currentTime: at(0.72), endingStart: at(0.75) }, true, "before a long ending"],
        [{ currentTime: at(0.8), endingStart: at(0.4) }, true, "a mid-episode 'ending' doesn't count"],
        [{ completion: "pending" }, false, "save in flight"],
        [{ completion: "saved" }, false, "saved"],
        [{ completion: "failed" }, true, "the save was given up"],
        [{ listProgress: 5 }, false, "already in the list"],
        [{ markable: false }, false, "not an anime episode"],
        [{ duration: 0 }, false, "no duration yet"],
    ]
    for (const [overrides, offered, why] of table) assert.equal(offerMarkOnNextEpisode(playback(overrides)), offered, why)
})

test("the 'Mark as watched' card opens on the choice that doesn't mark", () => {
    assert.equal(MARK_PROMPT_DEFAULT_FOCUS, "secondary", "Continue without marking")
    assert.notEqual(MARK_PROMPT_DEFAULT_FOCUS, "confirm")
})

test("the automatic save: once, at the completion point, never after the user's own choice", () => {
    const due = (currentTime: number, endingStart: number | null, choice: UserWatchedChoice = "none", alreadyRequested = false) =>
        autoCompletionDue({ currentTime, duration: OP_DURATION, endingStart, alreadyRequested, choice })
    assert.equal(due(1118, OP_CREDITS), false, "79 % before a known ending")
    assert.equal(due(1204, OP_CREDITS), true, "85 % before the credits")
    assert.equal(due(EARLY_CREDITS, EARLY_CREDITS), true, "credits before 85 %")
    assert.equal(due(OP_CREDITS, OP_CREDITS), true, "the credits")
    assert.equal(due(OP_CREDITS, OP_CREDITS, "none", true), false, "only once")
    assert.equal(due(OP_CREDITS, OP_CREDITS, "unmarked"), false, "unmarked with the eye: respected")
    assert.equal(due(OP_CREDITS, OP_CREDITS, "marked"), false, "marked with the eye: already saved, no second save")
    assert.equal(due(1210, null), true, "85 % without an ending")
})

/**
 * The player's automatic save, played second by second against the real save
 * queue and a fake update-progress endpoint, then the player is left (the
 * queue is flushed, as on Back / Stop / Home).
 */
async function playThenLeave(options: { until: number; endingStart: number | null; choice?: UserWatchedChoice; step?: number }) {
    const sent: PendingCompletionSave[] = []
    const queue = createCompletionSaveQueue({
        load: () => null,
        persist: () => {},
        send: async (save) => {
            sent.push(save)
        },
        canSend: () => true,
        now: () => 0,
        setTimer: () => 0,
        clearTimer: () => {},
    })
    let requested = false
    let savedAt: number | null = null
    for (let time = 0; time <= options.until; time += options.step ?? 1) {
        if (autoCompletionDue({ currentTime: time, duration: OP_DURATION, endingStart: options.endingStart, alreadyRequested: requested, choice: options.choice ?? "none" })) {
            requested = true
            savedAt = time
            queue.save({ serverUrl: "http://192.0.2.10:43211", profileId: 1, mediaId: 21, episodeNumber: 1130, totalEpisodes: 0 })
        }
    }
    await queue.flush("left the episode")
    for (let i = 0; i < 10; i++) await Promise.resolve()
    return Object.assign(sent, { savedAt })
}

test("regression (One Piece 1130): leaving at 79 %, before the credits and before 85 %, sends no update-progress", async () => {
    assert.deepEqual([...await playThenLeave({ until: 1118, endingStart: OP_CREDITS })], [])
    assert.deepEqual([...await playThenLeave({ until: 1118, endingStart: null })], [], "ending unknown")
    assert.deepEqual([...await playThenLeave({ until: 1118, endingStart: 600 })], [], "a wrong mid-episode ending is ignored")
    assert.deepEqual([...await playThenLeave({ until: EARLY_CREDITS - 30, endingStart: EARLY_CREDITS })], [], "30 s before early credits, below 85 %")
})

test("credits before 85 % mark at the credits; 85 % before the credits marks at 85 %; one request each", async () => {
    const early = await playThenLeave({ until: 1400, endingStart: EARLY_CREDITS })
    assert.equal(early.length, 1)
    assert.equal(early.savedAt, EARLY_CREDITS)
    assert.equal(early[0].episodeNumber, 1130)
    const late = await playThenLeave({ until: 1400, endingStart: OP_CREDITS })
    assert.equal(late.length, 1)
    assert.equal(late.savedAt, Math.ceil(OP_85))
    const unknown = await playThenLeave({ until: 1400, endingStart: null })
    assert.equal(unknown.savedAt, Math.ceil(OP_85))
})

test("passing 85 % then leaving 30 s before the credits: already marked", async () => {
    const sent = await playThenLeave({ until: OP_CREDITS - 30, endingStart: OP_CREDITS })
    assert.equal(sent.length, 1)
})

test("a manual unmark blocks the automatic save at either point; a manual mark means no second save", async () => {
    for (const endingStart of [EARLY_CREDITS, OP_CREDITS, null]) {
        assert.deepEqual([...await playThenLeave({ until: 1400, endingStart, choice: "unmarked" })], [], `unmarked, ending ${endingStart}`)
        assert.deepEqual([...await playThenLeave({ until: 1400, endingStart, choice: "marked" })], [], `marked, ending ${endingStart}`)
    }
})

const eyeAt = (overrides: Partial<PlayerEyeState> = {}): PlayerEyeState => ({
    sourceId: "ep5",
    mediaId: 21,
    episodeNumber: 5,
    progress: 4,
    choice: "none",
    ...overrides,
})

test("player eye: shows watched from the list progress, and once the automatic save is under way", () => {
    const table: [Partial<PlayerEyeState>, CompletionMark, number, string][] = [
        [{ progress: 4 }, "idle", 4, "not watched"],
        [{ progress: 5 }, "idle", 5, "watched in the list"],
        [{ progress: 9 }, "idle", 9, "list past it"],
        [{ progress: 4 }, "pending", 5, "the credits save is being sent"],
        [{ progress: 4 }, "saved", 5, "the credits save went through"],
        [{ progress: 4 }, "failed", 4, "the save was given up"],
        [{ progress: 4, choice: "unmarked" }, "saved", 4, "unmarked after the save: stays unwatched"],
    ]
    for (const [overrides, completion, progress, why] of table) assert.equal(playerEyeProgress(eyeAt(overrides), completion), progress, why)
})

test("player eye: toggle on marks N (with the range toast), toggle off saves N - 1 and drops the automatic save", () => {
    const on = playerEyeToggle(eyeAt({ progress: 4 }), "idle")
    assert.equal(on.toggle.nextProgress, 5)
    assert.equal(on.toggle.toast, null)
    assert.deepEqual(on.next, eyeAt({ progress: 5, choice: "marked" }))
    assert.equal(on.cancelCompletion, false)

    const range = playerEyeToggle(eyeAt({ progress: 1 }), "idle")
    assert.equal(range.toggle.toast, "Marked 2–5 as watched", "same as the anime page's eye")

    const off = playerEyeToggle(on.next, "idle")
    assert.equal(off.toggle.nextProgress, 4)
    assert.deepEqual(off.next, eyeAt({ progress: 4, choice: "unmarked" }))
    assert.equal(off.cancelCompletion, true)

    const offAfterCredits = playerEyeToggle(eyeAt({ progress: 4 }), "saved")
    assert.equal(offAfterCredits.toggle.watched, true, "watched by the automatic save")
    assert.equal(offAfterCredits.toggle.nextProgress, 4)
    assert.equal(offAfterCredits.next.choice, "unmarked")
    assert.equal(playerEyeProgress(offAfterCredits.next, "saved"), 4, "the save's 'saved' doesn't bring it back")

    const offLater = playerEyeToggle(eyeAt({ progress: 9 }), "idle")
    assert.equal(offLater.toggle.toast, "Episode 5 and later marked unwatched (progress 4)")
})

test("player eye: manual unmark, then the credits or 85 %: the automatic save doesn't mark it again", () => {
    const off = playerEyeToggle(eyeAt({ progress: 5 }), "idle")
    assert.equal(autoCompletionDue({ currentTime: OP_CREDITS, duration: OP_DURATION, endingStart: OP_CREDITS, alreadyRequested: false, choice: off.next.choice }), false)
    assert.equal(autoCompletionDue({ currentTime: 1204, duration: OP_DURATION, endingStart: null, alreadyRequested: false, choice: off.next.choice }), false, "85 %")
    assert.equal(autoCompletionDue({ currentTime: EARLY_CREDITS, duration: OP_DURATION, endingStart: EARLY_CREDITS, alreadyRequested: false, choice: off.next.choice }), false, "early credits")
    // Unmarked after the credits save: that save is dropped and not requested again.
    const late = playerEyeToggle(eyeAt({ progress: 4 }), "pending")
    assert.equal(late.cancelCompletion, true)
    assert.equal(autoCompletionDue({ currentTime: 1400, duration: OP_DURATION, endingStart: OP_CREDITS, alreadyRequested: true, choice: late.next.choice }), false)
})

test("player eye: manual mark, then the credits: no second save", () => {
    const on = playerEyeToggle(eyeAt({ progress: 4 }), "idle")
    assert.equal(autoCompletionDue({ currentTime: OP_CREDITS, duration: OP_DURATION, endingStart: OP_CREDITS, alreadyRequested: false, choice: on.next.choice }), false)
})

test("player eye and the 'Mark as watched and continue' card agree", () => {
    const card = (eye: PlayerEyeState, completion: CompletionMark) => offerMarkOnNextEpisode(playback({
        completion,
        listProgress: playerEyeProgress(eye, completion),
        episodeNumber: eye.episodeNumber,
    }))
    assert.equal(card(eyeAt({ progress: 4 }), "idle"), true, "unwatched: offered")
    const on = playerEyeToggle(eyeAt({ progress: 4 }), "idle")
    assert.equal(card(on.next, "idle"), false, "marked with the eye: not asked again")
    const off = playerEyeToggle(on.next, "idle")
    assert.equal(card(off.next, "idle"), true, "unmarked again: offered")
    assert.equal(card(eyeAt({ progress: 4 }), "pending"), false, "the credits save is under way")
})

test("player eye: a failed save rolls back, and puts back an automatic save the press dropped", () => {
    const before = eyeAt({ progress: 4 })
    assert.deepEqual(playerEyeRollback(before, "pending", true), { state: eyeAt({ progress: 5 }), requeueCompletion: true })
    assert.deepEqual(playerEyeRollback(before, "saved", true), { state: eyeAt({ progress: 5 }), requeueCompletion: false })
    assert.deepEqual(playerEyeRollback(before, "idle", false), { state: before, requeueCompletion: false })
})

test("player eye: the next episode keeps the progress the player saved, a new anime starts from its list", () => {
    const marked = eyeAt({ progress: 5, choice: "marked" })
    // The player copies the first episode's (now stale) list data into the next source.
    assert.deepEqual(playerEyeStart({ state: marked, completion: "idle" }, { id: "ep6", mediaId: 21, episodeNumber: 6, listProgress: 4 }), eyeAt({ sourceId: "ep6", episodeNumber: 6, progress: 5 }))
    assert.equal(playerEyeStart({ state: eyeAt({ progress: 4 }), completion: "saved" }, { id: "ep6", mediaId: 21, episodeNumber: 6, listProgress: 4 }).progress, 5, "the credits save counts")
    assert.equal(playerEyeStart({ state: eyeAt({ progress: 4, choice: "unmarked" }), completion: "idle" }, { id: "ep6", mediaId: 21, episodeNumber: 6, listProgress: 5 }).progress, 4, "an unmark counts")
    assert.equal(playerEyeStart({ state: marked, completion: "idle" }, { id: "x1", mediaId: 99, episodeNumber: 1, listProgress: 7 }).progress, 7)
    assert.equal(playerEyeStart(null, { id: "ep1", mediaId: 21, episodeNumber: 1, listProgress: null }).progress, 0)
    // A direct-play retry: same episode, fresh link and source id. The unmark stands.
    const retried = playerEyeStart({ state: eyeAt({ progress: 4, choice: "unmarked" }), completion: "idle" }, { id: "ep5-retry", mediaId: 21, episodeNumber: 5, listProgress: 5 })
    assert.deepEqual(retried, eyeAt({ sourceId: "ep5-retry", progress: 4, choice: "unmarked" }))
})

test("player eye: only for list-tracked main episodes", () => {
    const base = { mediaId: 21, episodeNumber: 5, episodeType: "main" as string | null, connected: true, hasListData: true, profilesEnforced: true, hasProfile: true }
    const table: [Partial<typeof base>, boolean, string][] = [
        [{}, true, "a main episode"],
        [{ episodeType: null }, true, "episode details unknown: counted as main"],
        [{ hasListData: false }, true, "online, not in the list yet (like the anime page's eye)"],
        [{ mediaId: 0 }, false, "no AniList id"],
        [{ episodeNumber: 0 }, false, "no episode number"],
        [{ episodeType: "special" }, false, "a special isn't counted in progress"],
        [{ episodeType: "nc" }, false, "NC OP/ED"],
        [{ connected: false, hasListData: false }, false, "offline playback without the list"],
        [{ connected: false }, true, "offline with the list: the offline queue saves it"],
        [{ hasProfile: false }, false, "profiles enforced, no profile"],
        [{ hasProfile: false, profilesEnforced: false }, true, "no profiles on the server"],
    ]
    for (const [overrides, visible, why] of table) assert.equal(playerEyeVisible({ ...base, ...overrides }), visible, why)
})

test("player eye: label under the button and what Audio Guidance reads", () => {
    assert.deepEqual(playerEyeLabels(7, false), { label: "Mark as watched", spokenLabel: "Episode 7 is not watched. Mark as watched" })
    assert.deepEqual(playerEyeLabels(7, true), { label: "Mark as unwatched", spokenLabel: "Episode 7 is watched. Mark as unwatched" })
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

type FakeElement = { name: string; getBoundingClientRect: () => LayoutRect }

/** The anime page's episode grid: two rows of four cards with their eyes, then the next section. */
function episodeGrid() {
    const step = EPISODE_CARD_WIDTH + EPISODE_GRID_GAP
    const rowTop = [0, 340]
    const elements: FakeElement[] = []
    const anchor = new Map<FakeElement, FakeElement>()
    const satellite = new Map<FakeElement, FakeElement>()
    const add = (name: string, rect: LayoutRect) => {
        const element = { name, getBoundingClientRect: () => ({ ...rect }) }
        elements.push(element)
        return element
    }
    for (const [row, top] of rowTop.entries()) {
        for (let col = 0; col < 4; col++) {
            const n = row * 4 + col + 1
            const card = add(`card${n}`, episodeCardRect(64 + col * step, top))
            const eye = add(`eye${n}`, watchedEyeRect(64 + col * step, top))
            anchor.set(eye, card)
            satellite.set(card, eye)
        }
    }
    // What lies under the grid: the next section (another list, the seasons row...).
    add("next-section", { left: 64, top: 720, right: 474, bottom: 960 })
    return { elements, anchor, satellite }
}

/** One D-pad step with the focus engine's own rules (satellitePlan + rankCandidates). */
function step(grid: ReturnType<typeof episodeGrid>, from: string, direction: Direction, links = true): string | null {
    const current = grid.elements.find(e => e.name === from)!
    const others = grid.elements.filter(e => e !== current) as unknown as Element[]
    const plan = links
        ? satellitePlan(current as unknown as Element, others, direction, {
            anchorOf: el => grid.anchor.get(el as unknown as FakeElement) as unknown as Element | undefined,
            satelliteOf: el => grid.satellite.get(el as unknown as FakeElement) as unknown as Element | undefined,
        })
        : { from: current.getBoundingClientRect(), candidates: others.filter(el => !grid.anchor.has(el as unknown as FakeElement)) }
    if ("target" in plan) return (plan.target as unknown as FakeElement).name
    const ranked = rankCandidates(plan.from, plan.candidates, direction)
    return (ranked[0]?.element as unknown as FakeElement | undefined)?.name ?? null
}

test("D-pad: Down from an episode goes to its eye (drawn under the art), Up comes back", () => {
    const grid = episodeGrid()
    for (const n of [1, 4, 5, 8]) {
        assert.equal(step(grid, `card${n}`, "down"), `eye${n}`, `card${n} down`)
        assert.equal(step(grid, `eye${n}`, "up"), `card${n}`, `eye${n} up`)
    }
})

test("D-pad: Left / Right on episodes move between episodes, never to an eye", () => {
    const grid = episodeGrid()
    const table: [string, Direction, string | null][] = [
        ["card1", "right", "card2"],
        ["card2", "right", "card3"],
        ["card2", "left", "card1"],
        ["card4", "left", "card3"],
        ["card5", "right", "card6"],
        ["card6", "left", "card5"],
        // Up from the row below goes to the card above, not its eye.
        ["card5", "up", "card1"],
        ["card7", "up", "card3"],
    ]
    for (const [from, direction, expected] of table) assert.equal(step(grid, from, direction), expected, `${direction} from ${from}`)
})

test("D-pad: Down from an eye continues as Down from its episode did (next row, then the next section)", () => {
    const grid = episodeGrid()
    for (let n = 1; n <= 8; n++) {
        // Down from the card without eyes (main before this change) is where Down from the eye must go.
        assert.equal(step(grid, `eye${n}`, "down"), step(grid, `card${n}`, "down", false), `eye${n} down`)
    }
    assert.equal(step(grid, "eye1", "down"), "card5")
    assert.equal(step(grid, "eye8", "down"), "next-section", "the last row's eye goes on to the next section")
    // Up from the next section returns to the grid's cards, not to an eye.
    assert.ok(step(grid, "next-section", "up")?.startsWith("card"))
})

test("D-pad: Left / Right on an eye move to the neighbouring eyes of the row, and stop at its ends", () => {
    const grid = episodeGrid()
    const table: [string, Direction, string | null][] = [
        ["eye1", "right", "eye2"],
        ["eye2", "right", "eye3"],
        ["eye3", "left", "eye2"],
        ["eye5", "right", "eye6"],
        ["eye1", "left", null],
        ["eye4", "right", null],
    ]
    for (const [from, direction, expected] of table) assert.equal(step(grid, from, direction), expected, `${direction} from ${from}`)
})

test("D-pad: in a vertical list, Left / Right from an eye go nowhere", () => {
    const elements: FakeElement[] = []
    const anchor = new Map<FakeElement, FakeElement>()
    const satellite = new Map<FakeElement, FakeElement>()
    for (let n = 1; n <= 3; n++) {
        const top = (n - 1) * 340
        const card = { name: `card${n}`, getBoundingClientRect: () => episodeCardRect(64, top) }
        const eye = { name: `eye${n}`, getBoundingClientRect: () => watchedEyeRect(64, top) }
        elements.push(card, eye)
        anchor.set(eye, card)
        satellite.set(card, eye)
    }
    elements.push({ name: "side-button", getBoundingClientRect: () => ({ left: 900, top: 240, right: 1100, bottom: 300 }) })
    const grid = { elements, anchor, satellite }
    assert.equal(step(grid, "eye1", "right"), null, "no jump to an unrelated button")
    assert.equal(step(grid, "eye2", "left"), null)
    assert.equal(step(grid, "eye1", "down"), "card2")
    assert.equal(step(grid, "card1", "right"), "side-button", "the card itself still moves as before")
})

test("the eye stays drawn inside its card, and its button never overlaps the next card", () => {
    const step = EPISODE_CARD_WIDTH + EPISODE_GRID_GAP
    assert.ok(watchedEyeRect(64, 0).right < episodeCardRect(64 + step, 0).left)
    const icon = watchedEyeIconRect(64, 0)
    const card = episodeCardRect(64, 0)
    assert.ok(icon.left > card.left && icon.right < card.right)
})

test("OK on a Continue watching card: a tap plays it, a hold (any key repeat) opens its actions", () => {
    const table: [number, "press" | "actions"][] = [[0, "press"], [1, "actions"], [8, "actions"]]
    for (const [repeats, action] of table) assert.equal(cardOkAction(repeats), action, `${repeats} repeats`)
})

test("'Ask to mark as watched' is gone: the TV doesn't sync that field any more", () => {
    assert.equal("askMarkWatchedOnLeave" in pickSyncedPlayerPrefs({ askMarkWatchedOnLeave: false } as Record<string, unknown>), false)
})
