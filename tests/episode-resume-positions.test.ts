import assert from "node:assert/strict"
import test from "node:test"
import type { Continuity_EpisodeProgress, Continuity_EpisodeProgressByMedia, Continuity_WatchHistory } from "../src/api/generated/types.ts"
import {
    DEFAULT_RESUME_RULE,
    type EpisodeProgress,
    type EpisodeProgressByMedia,
    getSavedEpisodeMinutesLeft,
    getSavedEpisodePercent,
    getSavedEpisodePosition,
    getWatchHistoryResumePercent,
    getWatchHistoryResumePosition,
    WEB_TV_RESUME_RULE,
} from "../src/features/player/domain/resume-position.ts"
import {
    EPISODE_PROGRESS_BATCH_LIMIT,
    episodeProgressBatches,
    isRouteMissingError,
} from "../src/features/player/infrastructure/episode-progress-request.ts"

const MEDIA = 21
const row = (episodeNumber: number, positionSec: number, duration: number, completed = false, updatedAt = 1766000000): EpisodeProgress =>
    ({ episodeNumber, positionSec, duration, completed, updatedAt })

// Profile 3's real case: episode 6 left at 673 of 1398 s, then episode 5 opened for 30 s.
// The series' watch history now points at episode 5; episode 6 keeps its own row.
const profile3History: Continuity_WatchHistory = {
    [MEDIA]: { kind: "mediastream", filepath: "", mediaId: MEDIA, episodeNumber: 5, currentTime: 30, duration: 1394 },
}
const profile3Episodes = [row(5, 30, 1394, false, 1766000100), row(6, 673, 1398, false, 1766000000)]
const ep = (episodeNumber: number) => ({ mediaId: MEDIA, episodeNumber })

test("profile 3: the episode 6 card still shows about 48 % and resumes at 673 s after episode 5 was opened", () => {
    assert.equal(getWatchHistoryResumePercent(profile3History, ep(6), WEB_TV_RESUME_RULE, profile3Episodes), 48)
    assert.equal(getWatchHistoryResumePosition(profile3History, ep(6), WEB_TV_RESUME_RULE, profile3Episodes), 673)
    // The anime page's bar and the phone's rule say the same.
    assert.equal(getSavedEpisodePercent(profile3History, ep(6), profile3Episodes), 48)
    assert.equal(getWatchHistoryResumePosition(profile3History, ep(6), DEFAULT_RESUME_RULE, profile3Episodes), 673)
    assert.equal(getSavedEpisodeMinutesLeft(profile3History, ep(6), profile3Episodes), 12)
    // Episode 5 resumes at its own 30 s (from 10 s in on webOS), with a small bar.
    assert.equal(getWatchHistoryResumePosition(profile3History, ep(5), WEB_TV_RESUME_RULE, profile3Episodes), 30)
    assert.equal(getWatchHistoryResumePercent(profile3History, ep(5), WEB_TV_RESUME_RULE, profile3Episodes), 2)
    // The anime page hides a bar under 5 %, as before.
    assert.equal(getSavedEpisodePercent(profile3History, ep(5), profile3Episodes), 0)
})

test("profile 3 on an older server (no per-episode route): the watch history decides, as before", () => {
    for (const episodes of [undefined, null]) {
        assert.equal(getWatchHistoryResumePercent(profile3History, ep(6), WEB_TV_RESUME_RULE, episodes), 0)
        assert.equal(getWatchHistoryResumePosition(profile3History, ep(6), WEB_TV_RESUME_RULE, episodes), null)
        assert.equal(getWatchHistoryResumePosition(profile3History, ep(5), WEB_TV_RESUME_RULE, episodes), 30)
    }
})

test("an episode without its own row falls back to the series' watch history", () => {
    const history: Continuity_WatchHistory = {
        [MEDIA]: { kind: "mediastream", filepath: "", mediaId: MEDIA, episodeNumber: 7, currentTime: 600, duration: 1400 },
    }
    // Rows for other episodes only (saved before the server kept every episode, for example).
    assert.equal(getWatchHistoryResumePosition(history, ep(7), WEB_TV_RESUME_RULE, [row(6, 673, 1398)]), 600)
    assert.equal(getWatchHistoryResumePosition(history, ep(7), WEB_TV_RESUME_RULE, []), 600)
    assert.equal(getSavedEpisodePercent(history, ep(7), []), 43)
    // Nothing saved for the episode at all.
    assert.equal(getSavedEpisodePosition(history, ep(8), []), null)
    assert.equal(getWatchHistoryResumePercent(history, ep(8), WEB_TV_RESUME_RULE, []), 0)
})

test("the episode's own row wins over the watch history for the same episode", () => {
    const history: Continuity_WatchHistory = {
        [MEDIA]: { kind: "mediastream", filepath: "", mediaId: MEDIA, episodeNumber: 6, currentTime: 200, duration: 1398 },
    }
    assert.equal(getWatchHistoryResumePosition(history, ep(6), WEB_TV_RESUME_RULE, [row(6, 673, 1398)]), 673)
})

test("watched: left at 90 % or more, or completed at or near the start, means no bar and a start from the beginning", () => {
    // completed stays true when the episode is watched again from the start: at 0 it is still watched.
    for (const rewatchStart of [[row(4, 0, 1400, true)], [row(4, 5, 1400, true)], [row(4, 20, 1400, true)]]) {
        assert.equal(getSavedEpisodePosition(undefined, ep(4), rewatchStart)?.watched, true)
        assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, rewatchStart), null)
        assert.equal(getWatchHistoryResumePercent(undefined, ep(4), WEB_TV_RESUME_RULE, rewatchStart), 0)
        assert.equal(getSavedEpisodePercent(undefined, ep(4), rewatchStart), 0)
    }
    // Completed and at 90 % or more: watched.
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 1300, 1400, true)])?.watched, true)
    // Completed without a duration: watched, as before.
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 500, 0, true)])?.watched, true)
    // 90 % without the flag (an older save).
    const nearEnd = [row(4, 1260, 1400)]
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, nearEnd), null)
    assert.equal(getSavedEpisodePercent(undefined, ep(4), nearEnd), 0)
    // Just under 90 % still resumes.
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 1259, 1400)]), 1259)
})

test("a re-watched episode (completed) left halfway resumes there with its bar", () => {
    const rewatch = [row(4, 500, 1400, true)]
    assert.equal(getSavedEpisodePosition(undefined, ep(4), rewatch)?.watched, false)
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, rewatch), 500)
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), DEFAULT_RESUME_RULE, rewatch), 500)
    assert.equal(getWatchHistoryResumePercent(undefined, ep(4), WEB_TV_RESUME_RULE, rewatch), 36)
    assert.equal(getSavedEpisodePercent(undefined, ep(4), rewatch), 36)
    assert.equal(getSavedEpisodeMinutesLeft(undefined, ep(4), rewatch), 15)
    // The window's edges: from 10 s and 2 % in (28 s of 1400), up to just under 90 %.
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 27, 1400, true)])?.watched, true)
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 28, 1400, true)])?.watched, false)
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 28, 1400, true)]), 28)
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 1259, 1400, true)])?.watched, false)
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 1259, 1400, true)]), 1259)
    assert.equal(getSavedEpisodePosition(undefined, ep(4), [row(4, 1260, 1400, true)])?.watched, true)
})

test("the display rules: webOS bar from 10 s in, other bars from 5 %, none without a duration", () => {
    assert.equal(getWatchHistoryResumePercent(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 9, 1400)]), 0)
    assert.equal(getWatchHistoryResumePercent(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 12, 1400)]), 1)
    assert.equal(getSavedEpisodePercent(undefined, ep(4), [row(4, 56, 1400)]), 0)
    assert.equal(getSavedEpisodePercent(undefined, ep(4), [row(4, 70, 1400)]), 5)
    assert.equal(getWatchHistoryResumePosition(undefined, ep(4), WEB_TV_RESUME_RULE, [row(4, 600, 0)]), null)
    assert.equal(getSavedEpisodePercent(undefined, ep(4), [row(4, 600, 0)]), 0)
    assert.equal(getSavedEpisodeMinutesLeft(undefined, ep(4), [row(4, 600, 0)]), 0)
})

test("the server's per-episode types fit the player's own", () => {
    const server: Continuity_EpisodeProgress = { episodeNumber: 6, positionSec: 673, duration: 1398, completed: false, updatedAt: 1 }
    const byMedia: Continuity_EpisodeProgressByMedia = { [MEDIA]: [server] }
    const mine: EpisodeProgressByMedia = byMedia
    assert.equal(getWatchHistoryResumePosition(undefined, ep(6), WEB_TV_RESUME_RULE, mine[MEDIA]), 673)
})

test("batch requests: each id once, sorted, at most 100 per request", () => {
    assert.deepEqual(episodeProgressBatches([3, 1, 3, 2, 0, -4, 1.5]), [[1, 2, 3]])
    assert.deepEqual(episodeProgressBatches([]), [])
    const many = Array.from({ length: 205 }, (_, index) => 205 - index)
    const batches = episodeProgressBatches(many)
    assert.equal(EPISODE_PROGRESS_BATCH_LIMIT, 100)
    assert.deepEqual(batches.map(batch => batch.length), [100, 100, 5])
    assert.equal(batches[0][0], 1)
    assert.equal(batches[2][4], 205)
})

test("an older server without the route is recognised, other errors are not", () => {
    // Echo's 404 reads as "Unknown error occurred" in the app.
    assert.equal(isRouteMissingError({ status: 404, error: "Unknown error occurred" }), true)
    assert.equal(isRouteMissingError({ status: 405, error: "Method Not Allowed" }), true)
    assert.equal(isRouteMissingError({ error: "route not found" }), true)
    assert.equal(isRouteMissingError({ status: 500, error: "Not Found" }), true)
    assert.equal(isRouteMissingError({ status: 401, error: "PROFILE_REQUIRED" }), false)
    assert.equal(isRouteMissingError({ status: 404 - 4, error: "invalid media id" }), false)
    assert.equal(isRouteMissingError({ status: 403, error: "PROFILE_NOT_FOUND" }), false)
    assert.equal(isRouteMissingError(new Error("Network request failed")), false)
    assert.equal(isRouteMissingError(null), false)
})

test("the resume waits up to 1.5 s for the episode's own positions on their way, then uses the watch history (review of #122)", async () => {
    const { EPISODE_POSITIONS_WAIT_MS, episodePositionsWaitMs } = await import("../src/features/player/domain/resume-position.ts")
    assert.equal(EPISODE_POSITIONS_WAIT_MS, 1500)
    assert.equal(episodePositionsWaitMs(false, 0), 0)
    assert.equal(episodePositionsWaitMs(true, 0), 1500)
    assert.equal(episodePositionsWaitMs(true, 400), 1100)
    assert.equal(episodePositionsWaitMs(true, 1500), 0)
    assert.equal(episodePositionsWaitMs(true, 9000), 0)
    // Profile 3: the player is ready before the positions arrive. Deciding at once (from the
    // watch history, which points at episode 5) would start episode 6 at 0; waiting, the
    // positions arrive 400 ms later and episode 6 resumes at 673 s.
    const decide = (loading: boolean, episodes: typeof profile3Episodes | undefined, waitedMs: number) =>
        episodePositionsWaitMs(loading, waitedMs) > 0
            ? "wait"
            : getWatchHistoryResumePosition(profile3History, ep(6), WEB_TV_RESUME_RULE, episodes)
    assert.equal(decide(true, undefined, 0), "wait")
    assert.equal(decide(false, profile3Episodes, 400), 673)
    // They never arrive (a slow server): after 1.5 s, the watch history decides, as an older server.
    assert.equal(decide(true, undefined, 1500), null)
})

test("a row saved without the episode's length borrows it from the watch history of the same episode (review of #122)", () => {
    const history: Continuity_WatchHistory = {
        [MEDIA]: { kind: "mediastream", filepath: "", mediaId: MEDIA, episodeNumber: 6, currentTime: 600, duration: 1398 },
    }
    // Before: the row's duration 0 hid the watch history's length, so episode 6 started at 0.
    assert.deepEqual(getSavedEpisodePosition(history, ep(6), [row(6, 673, 0)]), { positionSec: 673, duration: 1398, watched: false })
    assert.equal(getWatchHistoryResumePosition(history, ep(6), WEB_TV_RESUME_RULE, [row(6, 673, 0)]), 673)
    assert.equal(getSavedEpisodePercent(history, ep(6), [row(6, 673, 0)]), 48)
    // The watch history is for another episode: nothing to borrow, no resume (as before).
    const otherEpisode: Continuity_WatchHistory = {
        [MEDIA]: { kind: "mediastream", filepath: "", mediaId: MEDIA, episodeNumber: 5, currentTime: 30, duration: 1394 },
    }
    assert.equal(getWatchHistoryResumePosition(otherEpisode, ep(6), WEB_TV_RESUME_RULE, [row(6, 673, 0)]), null)
    // A row with its own length keeps it.
    assert.equal(getSavedEpisodePosition(history, ep(6), [row(6, 673, 1400)])?.duration, 1400)
})
