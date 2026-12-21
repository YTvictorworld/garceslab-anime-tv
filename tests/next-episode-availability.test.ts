import assert from "node:assert/strict"
import test from "node:test"
import { lastAiredEpisode, naturalNextEpisodeNumber, nextEpisodeOffer, upNextAiringNote } from "../src/lib/player/next-episode-availability.ts"
import { upNextNoteShown } from "../src/features/player/domain/up-next.ts"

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

test("last aired episode", () => {
    assert.equal(lastAiredEpisode({ episode: 9, airingAt: now + hour }, now), 8)
    assert.equal(lastAiredEpisode({ episode: 9, airingAt: now - hour }, now), 9)
    assert.equal(lastAiredEpisode(null, now), null)
})

// #18's regression list. "At the end": 30 s before the end of a 1420 s episode, auto next on.
const atTheEnd = { autoNextEnabled: true, paused: false, eofReached: false, isPiPActive: false, currentTime: 1390, duration: 1420 }
const sunday = Date.UTC(2027, 0, 17, 0, 30) / 1000 // after `now`
const filler = new Map([[9, "filler" as const], [10, "filler" as const]])
type Airs = { episodeNumber: number; airingAt: number | null }

test("#18: an airing show at its latest aired episode: no card, and the note says when the next airs", () => {
    const offer = nextEpisodeOffer({ current: 8, total: 12, nextAiring: { episode: 9, airingAt: sunday }, now })
    assert.deepEqual(offer, { kind: "airs", episodeNumber: 9, airingAt: sunday })
    assert.equal(upNextNoteShown(atTheEnd), true)
    assert.equal(upNextAiringNote(offer as Airs, "Europe/Madrid"), "Episode 9 airs Sun, Jan 17, 1:30 AM")
    assert.equal(upNextAiringNote(offer as Airs, "America/Bogota"), "Episode 9 airs Sat, Jan 16, 7:30 PM")
})

test("#18: the next episode has aired: card", () => {
    const offer = nextEpisodeOffer({ current: 8, total: 12, nextAiring: { episode: 10, airingAt: sunday }, now })
    assert.deepEqual(offer, { kind: "play", plan: { episodeNumber: 9, skip: null } })
})

test("#18: a finished show at its last episode: no card and no note", () => {
    assert.equal(nextEpisodeOffer({ current: 12, total: 12, nextAiring: null, now }), null)
})

test("#18: Skip filler on and the next canon episode not aired: no card, the note names the canon episode", () => {
    const offer = nextEpisodeOffer({ current: 8, total: null, nextAiring: { episode: 11, airingAt: sunday }, now, tags: filler, skipFiller: true })
    assert.deepEqual(offer, { kind: "airs", episodeNumber: 11, airingAt: sunday })
    assert.equal(upNextAiringNote(offer as Airs, "UTC"), "Episode 11 airs Sun, Jan 17, 12:30 AM")
})

test("#18: Skip filler on, the canon episode further than the schedule: the note has no time", () => {
    const offer = nextEpisodeOffer({ current: 8, total: 24, nextAiring: { episode: 10, airingAt: sunday }, now, tags: filler, skipFiller: true })
    assert.deepEqual(offer, { kind: "airs", episodeNumber: 11, airingAt: null })
    assert.equal(upNextAiringNote(offer as Airs), "Episode 11 hasn't aired yet")
})

test("#18: Skip filler off: the aired filler episode is next", () => {
    const offer = nextEpisodeOffer({ current: 8, total: null, nextAiring: { episode: 11, airingAt: sunday }, now, tags: filler, skipFiller: false })
    assert.deepEqual(offer, { kind: "play", plan: { episodeNumber: 9, skip: null } })
})

test("#18: Skip filler on and the canon episode aired: it plays, skipping the filler", () => {
    const offer = nextEpisodeOffer({ current: 8, total: null, nextAiring: { episode: 12, airingAt: sunday }, now, tags: filler, skipFiller: true })
    assert.deepEqual(offer, { kind: "play", plan: { episodeNumber: 11, skip: { from: 9, to: 10, kinds: "filler" } } })
})

test("a finished show that ends on filler still offers its next episode", () => {
    const offer = nextEpisodeOffer({ current: 8, total: 10, now, tags: filler, skipFiller: true })
    assert.deepEqual(offer, { kind: "play", plan: { episodeNumber: 9, skip: null } })
})

test("#18: the note comes up at the card's moment, never during the episode, a pause or with auto next off", () => {
    assert.equal(upNextNoteShown({ ...atTheEnd, currentTime: 600 }), false)
    assert.equal(upNextNoteShown({ ...atTheEnd, currentTime: 1300 }), false)
    assert.equal(upNextNoteShown({ ...atTheEnd, currentTime: 1300, outroStart: 1291 }), true)
    assert.equal(upNextNoteShown({ ...atTheEnd, paused: true }), false)
    assert.equal(upNextNoteShown({ ...atTheEnd, autoNextEnabled: false }), false)
    assert.equal(upNextNoteShown({ ...atTheEnd, currentTime: 1420, eofReached: true, paused: true }), true)
})
