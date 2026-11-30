import assert from "node:assert/strict"
import test from "node:test"
import { lastAiredEpisode, lastPlayableEpisode, naturalNextEpisodeNumber } from "../src/lib/player/next-episode-availability.ts"

const now = 1_800_000_000
const hour = 3600

test("a finished show: next up to its last episode", () => {
    assert.equal(naturalNextEpisodeNumber({ current: 11, total: 12, now }), 12)
    assert.equal(naturalNextEpisodeNumber({ current: 12, total: 12, now }), null)
})

test("#18: an airing show at its latest aired episode has no next episode", () => {
    const nextAiring = { episode: 9, airingAt: now + 2 * hour }
    assert.equal(naturalNextEpisodeNumber({ current: 8, total: 12, nextAiring, now }), null)
    assert.equal(naturalNextEpisodeNumber({ current: 8, total: null, nextAiring, now }), null)
    assert.equal(naturalNextEpisodeNumber({ current: 7, total: null, nextAiring, now }), 8)
})

test("#18: once its airing time has passed (stale schedule) the episode is offered", () => {
    const nextAiring = { episode: 9, airingAt: now - hour }
    assert.equal(naturalNextEpisodeNumber({ current: 8, total: 12, nextAiring, now }), 9)
    assert.equal(naturalNextEpisodeNumber({ current: 9, total: null, nextAiring, now }), null)
})

test("#18: an episode in the source's list that hasn't aired is not offered", () => {
    const listed = [{ episodeNumber: 8 }, { episodeNumber: 9 }]
    const nextAiring = { episode: 9, airingAt: now + hour }
    assert.equal(naturalNextEpisodeNumber({ current: 8, listed, nextAiring, now }), null)
})

test("downloaded files play whatever the schedule says", () => {
    const listed = [{ episodeNumber: 8 }, { episodeNumber: 9 }]
    const nextAiring = { episode: 9, airingAt: now + hour }
    assert.equal(naturalNextEpisodeNumber({ current: 8, listed, nextAiring, listedArePlayable: true, now }), 9)
})

test("an airing show with no schedule and no count: nothing to offer", () => {
    assert.equal(naturalNextEpisodeNumber({ current: 5, total: null, nextAiring: null, now }), null)
    assert.equal(naturalNextEpisodeNumber({ current: null, total: 12, now }), null)
})

test("episode 0 (a prologue) is followed by episode 1", () => {
    assert.equal(naturalNextEpisodeNumber({ current: 0, total: 12, now }), 1)
})

test("last aired and last playable episode", () => {
    assert.equal(lastAiredEpisode({ episode: 9, airingAt: now + hour }, now), 8)
    assert.equal(lastAiredEpisode({ episode: 9, airingAt: now - hour }, now), 9)
    assert.equal(lastAiredEpisode(null, now), null)
    assert.equal(lastPlayableEpisode(24, { episode: 9, airingAt: now + hour }, now), 8)
    assert.equal(lastPlayableEpisode(null, { episode: 1153, airingAt: now + hour }, now), 1152)
    assert.equal(lastPlayableEpisode(12, null, now), 12)
    assert.equal(lastPlayableEpisode(null, null, now), null)
})

test("#18: Skip filler and recaps never lands on an episode that hasn't aired", async () => {
    const { planNextEpisode } = await import("../src/lib/episode-tags/next-episode.ts")
    const tags = new Map([[9, "filler" as const], [10, "filler" as const]])
    const nextAiring = { episode: 11, airingAt: now + hour }
    const natural = naturalNextEpisodeNumber({ current: 8, total: null, nextAiring, now })
    assert.equal(natural, 9)
    const plan = planNextEpisode({ current: 8, natural, tags, skipFiller: true, lastEpisode: lastPlayableEpisode(null, nextAiring, now) })
    assert.deepEqual(plan, { episodeNumber: 9, skip: null })
})
