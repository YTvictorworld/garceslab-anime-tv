import assert from "node:assert/strict"
import test from "node:test"
import { searchLikeAutoSelect } from "../src/features/stream-start/domain/auto-select-ranking.ts"
import { isEpisodeNotFoundError } from "../src/features/stream-start/domain/episode-not-found.ts"
import {
    GENERIC_START_ERROR_MESSAGE,
    isRawErrorDump,
    isSearchRateLimited,
    SEARCH_RATE_LIMITED_MESSAGE,
    startErrorText,
} from "../src/shared/utils/server-errors.ts"

// The owner's GA Test of 4d9d1e2: after a few quick starts the search service limited the
// searches, and the TV showed the server's raw text.
const OLD_SERVER_EVENT = {
    status: "failed",
    torrentName: "-",
    message: "Failed to select best torrent, promise rejected: map[code:RATE_LIMIT_EXCEEDED message:Rate limit exceeded status:429]",
}

test("the search rate limit reads as plain words, from a new or an older server", () => {
    assert.equal(startErrorText(OLD_SERVER_EVENT, "The debrid stream failed"), SEARCH_RATE_LIMITED_MESSAGE)
    assert.equal(startErrorText({ status: 500, error: "debridstream: Failed to start stream: promise rejected: map[status:429]" }, "x"), SEARCH_RATE_LIMITED_MESSAGE)
    const newServer = { status: 429, error: "Too many searches right now. Wait a minute and try again.", errorCode: "SEARCH_RATE_LIMITED", retryable: true }
    assert.equal(isSearchRateLimited(newServer), true)
    assert.equal(startErrorText(newServer, "x"), SEARCH_RATE_LIMITED_MESSAGE)
    assert.equal(startErrorText({ errorCode: "SEARCH_RATE_LIMITED", message: "whatever" }, "x"), SEARCH_RATE_LIMITED_MESSAGE)
    assert.equal(SEARCH_RATE_LIMITED_MESSAGE, "Too many searches right now. Wait a minute and try again.")
    // Not the episode-not-found card.
    assert.equal(isEpisodeNotFoundError(OLD_SERVER_EVENT), false)
    assert.equal(isEpisodeNotFoundError(newServer), false)
})

test("only the rate limit is read as one", () => {
    for (const error of [
        "Failed to select best torrent, no torrents found with any resolution",
        { error: "LANES_FULL: All 3 viewing slots are in use" },
        { status: 503, error: "The debrid service is down" },
        "Downloading... 42%",
        "Episode 429 isn't available",
    ]) {
        assert.equal(isSearchRateLimited(error), false, JSON.stringify(error))
    }
})

test("an internal dump is never shown: a generic sentence instead", () => {
    assert.equal(startErrorText({ message: "Failed to select best torrent, promise rejected: map[code:TIMEOUT]" }, "x"), GENERIC_START_ERROR_MESSAGE)
    assert.equal(startErrorText("panic: runtime error: index out of range", "x"), GENERIC_START_ERROR_MESSAGE)
    assert.equal(startErrorText({ error: "debridstream: something map[a:b]" }, "x"), GENERIC_START_ERROR_MESSAGE)
    assert.equal(GENERIC_START_ERROR_MESSAGE, "Something went wrong starting this episode. Try again.")
    // Sentences stay as they are (without a code or a service name).
    assert.equal(startErrorText({ error: "LANES_FULL: All 3 viewing slots are in use" }, "x"), "All 3 viewing slots are in use")
    assert.equal(startErrorText({ error: "TorBox is not signed in" }, "x"), "The debrid service is not signed in")
    assert.equal(startErrorText({}, "The debrid stream failed"), "The debrid stream failed")
    assert.equal(isRawErrorDump("A map of the show's seasons"), false)
    assert.equal(isRawErrorDump("Could not read the file list"), false)
})

test("the TV's pre-search stops a provider's resolutions after an error, not after an empty answer", async () => {
    const calls: string[] = []
    const media = { id: 1, title: { romaji: "Show" }, status: "RELEASING" } as Parameters<typeof searchLikeAutoSelect>[0]["media"]
    const profile = { resolutions: ["1080p", "720p", "480p", ""] }
    // Empty answers: every resolution is tried (a lower one can have releases).
    await searchLikeAutoSelect({
        search: async (variables) => { calls.push(`empty ${variables.resolution ?? "any"}`); return { torrents: [] } },
        providers: [{ id: "nyaa", canSmartSearch: true }],
        media,
        episodeNumber: 1,
        profile,
    })
    assert.deepEqual(calls, ["empty 1080p", "empty 720p", "empty 480p", "empty any"])
    calls.length = 0
    // A 429 (or a 500): one search, not three more.
    const results = await searchLikeAutoSelect({
        search: async (variables) => { calls.push(`limited ${variables.resolution ?? "any"}`); throw { status: 429, error: "promise rejected: map[status:429]" } },
        providers: [{ id: "nyaa", canSmartSearch: true }],
        media,
        episodeNumber: 1,
        profile,
    })
    assert.deepEqual(calls, ["limited 1080p"])
    assert.deepEqual(results.torrents, [])
})
