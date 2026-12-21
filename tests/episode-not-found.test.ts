import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
    createEpisodeNotFoundCard,
    EPISODE_NOT_FOUND_TEXT,
    episodeNotFoundFailure,
    isEpisodeNotFoundError,
    isEpisodeSearchEmpty,
} from "../src/features/stream-start/domain/episode-not-found.ts"

test("the server's 'no torrents found' failures mean the episode wasn't found", () => {
    // The stream state event of a failed auto-select (debrid-stream-state "failed").
    assert.equal(isEpisodeNotFoundError({ status: "failed", torrentName: "-", message: "Failed to select best torrent, no torrents found with any resolution" }), true)
    // POST /debrid/stream/start answering 500.
    assert.equal(isEpisodeNotFoundError({ status: 500, error: "debridstream: Failed to start stream: no torrents found with any resolution" }), true)
    assert.equal(isEpisodeNotFoundError({ status: 500, error: "debridstream: Failed to start stream: no torrents found, please select manually" }), true)
    // The direct stream's abort-open text, and a plain Error.
    assert.equal(isEpisodeNotFoundError("no torrents found"), true)
    assert.equal(isEpisodeNotFoundError(new Error("No torrents found")), true)
    // A structured code, if the server ever sends one for this case.
    assert.equal(isEpisodeNotFoundError({ errorCode: "NO_RELEASES_FOUND", error: "Nothing to play" }), true)
})

test("other failures keep their own handling", () => {
    for (const error of [
        { status: 401, error: "UNAUTHENTICATED" },
        { error: "LANES_FULL: All 3 viewing slots are in use" },
        { errorCode: "PLAYBACK_BUSY", error: "Another episode is playing" },
        { errorCode: "DEBRID_UNAVAILABLE", error: "The service is down" },
        { status: 503, error: "debridstream: Failed to start stream: service unavailable" },
        { status: "failed", message: "Failed to select best torrent, context canceled" },
        { status: 500, error: "debridstream: Failed to start stream: failed to find torrent" },
        { status: 500, error: "could not read the file list of \"x\"" },
        "No video files found in this release yet.",
        null,
        undefined,
        42,
    ]) {
        assert.equal(isEpisodeNotFoundError(error), false, JSON.stringify(error))
    }
    // A cancelled or replaced start has its own code, which decides even with the same words.
    assert.equal(isEpisodeNotFoundError({ errorCode: "STREAM_START_SUPERSEDED", error: "no torrents found" }), false)
    assert.equal(isEpisodeNotFoundError({ error: "STREAM_START_SESSION_ENDED: no torrents found" }), false)
})

test("a failure opens the card only where asked (the TV), and gives the card's short text", () => {
    const card = createEpisodeNotFoundCard()
    card.prepareRetry(() => {}, 7)
    assert.equal(episodeNotFoundFailure({ status: 500, error: "LANES_FULL: busy" }, true, 7, card), null)
    assert.equal(card.state().open, false)
    assert.equal(episodeNotFoundFailure("no torrents found", false, 7, card), EPISODE_NOT_FOUND_TEXT.short)
    assert.equal(card.state().open, false, "the phone keeps its message, no card")
    // Another start's failure, or one with no start in flight, opens nothing.
    assert.equal(episodeNotFoundFailure("no torrents found", true, 6, card), EPISODE_NOT_FOUND_TEXT.short)
    assert.equal(episodeNotFoundFailure("no torrents found", true, null, card), EPISODE_NOT_FOUND_TEXT.short)
    assert.equal(card.state().open, false)
    assert.equal(episodeNotFoundFailure("no torrents found", true, 7, card), EPISODE_NOT_FOUND_TEXT.short)
    assert.equal(card.state().open, true)
})

test("the card opens once per failure, OK closes it, Try again runs the same start once", () => {
    const card = createEpisodeNotFoundCard()
    const changes: boolean[] = []
    const stop = card.subscribe(() => changes.push(card.state().open))
    let runs = 0
    card.prepareRetry(() => { runs++ })
    // The HTTP answer and the stream event of the same failure.
    assert.equal(card.show(), true)
    assert.equal(card.show(), false)
    assert.deepEqual(changes, [true])
    assert.equal(card.canRetry(), true)
    card.close()
    assert.equal(card.state().open, false)
    assert.equal(runs, 0, "OK doesn't start anything")
    card.tryAgain()
    assert.equal(runs, 0, "nothing to retry once closed")
    card.show()
    card.tryAgain()
    assert.equal(runs, 1)
    assert.equal(card.state().open, false)
    assert.deepEqual(changes, [true, false, true, false])
    stop()
})

test("a screen running its own start, or the release search, puts its own Try again", () => {
    const card = createEpisodeNotFoundCard()
    const ran: string[] = []
    card.prepareRetry(() => ran.push("controller"))
    card.replaceRetry(() => ran.push("ignored while closed"))
    card.show()
    card.replaceRetry(() => ran.push("episode card"))
    card.tryAgain()
    assert.deepEqual(ran, ["episode card"])
    card.show(() => ran.push("search again"))
    card.tryAgain()
    assert.deepEqual(ran, ["episode card", "search again"])
})

test("an empty search for the episode opens the card; a typed search, an error or a search on its way don't", () => {
    const base = { answered: true, fetching: false, failed: false, count: 0, typedQuery: "" }
    assert.equal(isEpisodeSearchEmpty(base), true)
    assert.equal(isEpisodeSearchEmpty({ ...base, count: 3 }), false)
    assert.equal(isEpisodeSearchEmpty({ ...base, typedQuery: "jojo sbr" }), false)
    assert.equal(isEpisodeSearchEmpty({ ...base, typedQuery: "   " }), true)
    assert.equal(isEpisodeSearchEmpty({ ...base, failed: true }), false)
    assert.equal(isEpisodeSearchEmpty({ ...base, fetching: true }), false)
    assert.equal(isEpisodeSearchEmpty({ ...base, answered: false }), false)
})

test("the card's words are plain ASCII and never name the service", () => {
    for (const text of Object.values(EPISODE_NOT_FOUND_TEXT)) {
        assert.match(text, /^[\x20-\x7E]+$/, text)
        assert.doesNotMatch(text, /torbox|real-?debrid|debrid|alldebrid|premiumize|torrent/i, text)
    }
    assert.equal(EPISODE_NOT_FOUND_TEXT.title, "Sorry, we couldn't find this episode")
    assert.equal(EPISODE_NOT_FOUND_TEXT.body, "It isn't on our servers yet. Try again later or pick another episode.")
    // The card draws its sad face with the app's icon font, not an emoji: its source is ASCII only.
    const card = readFileSync(new URL("../src/features/stream-start/presentation/tv-episode-not-found-card.tsx", import.meta.url), "utf8")
    assert.match(card, /name="sad-outline"/)
    assert.match(card, /^[\x00-\x7F]*$/)
    assert.match(card, /label="OK"[\s\S]*hasTVPreferredFocus/)
    assert.match(card, /label="Try again"/)
})
