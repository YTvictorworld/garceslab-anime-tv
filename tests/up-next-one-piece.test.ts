import assert from "node:assert/strict"
import test from "node:test"
import { chapterSegments } from "../src/features/player/domain/chapter-types.ts"
import { naturalNextEpisodeNumber } from "../src/lib/player/next-episode-availability.ts"
import { upNextAllowed, upNextStage } from "../src/features/player/domain/up-next.ts"

/**
 * Issue #39: ONE PIECE (AniList 21, absolute numbering) episodes 1127, 1126 and 1125 over
 * debrid direct play, CR WEBRip, 1416 s: OP 0–100 s, ED (credits) 1291–1409 s by AniSkip for
 * 1125 only, then the next-episode preview. No chapters reach the player for these files.
 * AniList has no episode count for the airing show and the stream source has no episode
 * list; episode 1153 airs next.
 */
const now = Date.UTC(2026, 10, 30, 19, 2) / 1000
const onePiece = { total: null, nextAiring: { episode: 1153, airingAt: now + 5 * 86400 } }
const duration = 1416
const opEnd = 100
const ed1125 = 1291

/** What the TV player decides at `currentTime`: the card's stage, or null. */
function upNextCard(episode: number, currentTime: number, outroStart: number | null) {
    const next = naturalNextEpisodeNumber({ current: episode, listed: undefined, ...onePiece, now })
    const allowed = upNextAllowed({
        autoNextEnabled: true,
        canAutoAdvance: next !== null,
        paused: false,
        eofReached: false,
        isPiPActive: false,
        triggered: false,
        dismissedForGood: false,
    })
    return allowed ? upNextStage({ currentTime, duration, eofReached: false, outroStart, openingEnd: opEnd }) : null
}

test("#39: an airing stream has a next episode once it has aired, in any order", () => {
    assert.equal(naturalNextEpisodeNumber({ current: 1127, listed: undefined, ...onePiece, now }), 1128)
    assert.equal(naturalNextEpisodeNumber({ current: 1126, listed: undefined, ...onePiece, now }), 1127)
    assert.equal(naturalNextEpisodeNumber({ current: 1125, listed: undefined, ...onePiece, now }), 1126)
})

test("#39: episode 1125 (AniSkip ED): the card comes up when the credits start", () => {
    assert.equal(upNextCard(1125, ed1125 - 1, ed1125), null)
    assert.equal(upNextCard(1125, ed1125, ed1125), "early")
    assert.equal(upNextCard(1125, ed1125 + 60, ed1125), "early")
})

test("#39: episodes 1126 and 1127 (no ED times, no chapters): the card is up during the credits", () => {
    for (const episode of [1127, 1126]) {
        assert.equal(upNextCard(episode, 1200, null), null, "not during the episode")
        assert.equal(upNextCard(episode, duration - 90, null), "early", "the last 90 s")
        assert.equal(upNextCard(episode, 1340, null), "early", "mid-credits")
    }
})

test("#39: direct play with an unknown duration shows nothing rather than something wrong", () => {
    assert.equal(upNextStage({ currentTime: 1340, duration: 0, eofReached: false }), null)
    assert.equal(upNextStage({ currentTime: 1340, duration: Number.NaN, eofReached: false }), null)
    assert.equal(upNextStage({ currentTime: 1340, duration: Number.POSITIVE_INFINITY, eofReached: false }), null)
})

test("#39: a CR-style chapter list puts the card at the credits, or at the preview", () => {
    const withCredits = chapterSegments([
        { start: 0, title: "Intro" },
        { start: 100, title: "Episode" },
        { start: 1291, title: "Credits" },
        { start: 1386, title: "Preview" },
    ], duration)
    assert.equal(upNextStage({ currentTime: 1291, duration, eofReached: false, outroStart: withCredits.ed?.startTime }), "early")
    const previewOnly = chapterSegments([{ start: 0, title: "Episode" }, { start: 1386, title: "Next Episode Preview" }], duration)
    assert.equal(previewOnly.ed, null)
    assert.equal(upNextStage({ currentTime: 1380, duration, eofReached: false, outroStart: previewOnly.preview?.startTime }), null)
    assert.equal(upNextStage({ currentTime: 1386, duration, eofReached: false, outroStart: previewOnly.preview?.startTime }), "early")
})
