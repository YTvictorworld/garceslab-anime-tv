import assert from "node:assert/strict"
import test from "node:test"
import type { Anime_Episode, Continuity_WatchHistory, Status } from "../src/api/generated/types.ts"
import { buildContinueWatchingList, sortContinueWatchingEpisodes } from "../src/lib/continue-watching-order.ts"
import { getThemeSetting, THEME_SETTING_DEFAULTS } from "../src/lib/theme-settings.ts"

type Show = { id: number; title: string; episode: number; airDate: string; lastWatched?: string }

// The production case: six shows to continue, Bleach (aired 2004) watched last, and a theme
// without an order. With the old default (newest air date first) Bleach was 6th of 6, off-screen.
const SHOWS: Show[] = [
    { id: 1, title: "Frieren", episode: 12, airDate: "2026-11-21", lastWatched: "2026-12-10T20:00:00Z" },
    { id: 2, title: "Dandadan", episode: 5, airDate: "2026-10-30", lastWatched: "2026-12-12T21:00:00Z" },
    { id: 3, title: "Apothecary Diaries", episode: 8, airDate: "2026-09-02", lastWatched: "2026-12-01T19:00:00Z" },
    { id: 4, title: "One Piece", episode: 1100, airDate: "2024-03-10", lastWatched: "2026-12-15T22:00:00Z" },
    { id: 5, title: "Naruto Shippuden", episode: 30, airDate: "2007-09-13" },
    { id: 269, title: "Bleach", episode: 6, airDate: "2004-11-09", lastWatched: "2026-12-19T23:30:00Z" },
]

const episodeOf = (show: Show): Anime_Episode => ({
    type: "main",
    displayTitle: `Episode ${show.episode}`,
    episodeTitle: show.title,
    episodeNumber: show.episode,
    progressNumber: show.episode,
    isDownloaded: false,
    isInvalid: false,
    episodeMetadata: { airDate: show.airDate },
    baseAnime: { id: show.id, isAdult: false, title: { userPreferred: show.title } },
} as unknown as Anime_Episode)

const historyOf = (shows: Show[]): Continuity_WatchHistory => Object.fromEntries(shows
    .filter(show => show.lastWatched)
    .map(show => [show.id, {
        kind: "mediastream",
        filepath: "",
        mediaId: show.id,
        episodeNumber: show.episode,
        currentTime: 300,
        duration: 1440,
        timeUpdated: show.lastWatched,
    }])) as Continuity_WatchHistory

const statusWithOrder = (order: string | undefined) => ({ themeSettings: { continueWatchingDefaultSorting: order } } as unknown as Status)

const build = (sorting = getThemeSetting(statusWithOrder(""), "continueWatchingDefaultSorting")) => buildContinueWatchingList({
    libraryEpisodes: SHOWS.map(episodeOf),
    streamEpisodes: [],
    fallbackStreamView: "torrentstream",
    sorting,
    libraryEntries: [],
    watchHistory: historyOf(SHOWS),
    showAdultContent: false,
})

test("without a theme order, the show watched last comes first (Bleach ep 6 of 6 shows)", () => {
    const list = build()
    assert.equal(list.length, 6, "isAdult=false keeps every show")
    assert.equal(list[0].episode.baseAnime?.id, 269)
    assert.equal(list[0].episode.episodeNumber, 6)
    assert.deepEqual(list.map(item => item.episode.baseAnime?.id), [269, 4, 2, 1, 3, 5])
})

test("an empty or missing theme order falls back to most recently watched first", () => {
    assert.equal(THEME_SETTING_DEFAULTS.continueWatchingDefaultSorting, "LAST_WATCHED_DESC")
    assert.equal(getThemeSetting(statusWithOrder(""), "continueWatchingDefaultSorting"), "LAST_WATCHED_DESC")
    assert.equal(getThemeSetting(statusWithOrder(undefined), "continueWatchingDefaultSorting"), "LAST_WATCHED_DESC")
    assert.equal(getThemeSetting(undefined, "continueWatchingDefaultSorting"), "LAST_WATCHED_DESC")
})

test("an order the theme sets is kept", () => {
    assert.equal(getThemeSetting(statusWithOrder("AIRDATE_DESC"), "continueWatchingDefaultSorting"), "AIRDATE_DESC")
    const list = build("AIRDATE_DESC")
    assert.equal(list[list.length - 1].episode.baseAnime?.id, 269, "Bleach 6th of 6, as in production")
    assert.equal(list[0].episode.baseAnime?.id, 1)
})

test("adult shows are left out only when adult content is off", () => {
    const adult = { ...episodeOf(SHOWS[0]), baseAnime: { id: 99, isAdult: true } } as unknown as Anime_Episode
    const input = {
        libraryEpisodes: [adult, episodeOf(SHOWS[1])],
        streamEpisodes: [],
        fallbackStreamView: "library" as const,
        sorting: "LAST_WATCHED_DESC" as const,
        libraryEntries: [],
        watchHistory: {},
    }
    assert.deepEqual(buildContinueWatchingList({ ...input, showAdultContent: false }).map(item => item.episode.baseAnime?.id), [2])
    assert.equal(buildContinueWatchingList({ ...input, showAdultContent: true }).length, 2)
})

test("one card per show, a local file winning over a stream", () => {
    const streamed = episodeOf(SHOWS[0])
    const local = { ...episodeOf(SHOWS[0]), localFile: { path: "/anime/frieren-12.mkv" } } as unknown as Anime_Episode
    const list = buildContinueWatchingList({
        libraryEpisodes: [local],
        streamEpisodes: [streamed],
        fallbackStreamView: "torrentstream",
        sorting: "LAST_WATCHED_DESC",
        libraryEntries: [],
        watchHistory: {},
        showAdultContent: false,
    })
    assert.equal(list.length, 1)
    assert.equal(list[0].sourceView, "library")
})

test("the other orders keep lodash's rules: missing values last, then ascending", () => {
    const episodes = [episodeOf(SHOWS[4]), episodeOf(SHOWS[5])]
    episodes[0] = { ...episodes[0], episodeMetadata: {} } as unknown as Anime_Episode
    assert.deepEqual(sortContinueWatchingEpisodes(episodes, "AIRDATE", [], {}).map(e => e.baseAnime?.id), [269, 5])
    assert.deepEqual(sortContinueWatchingEpisodes(episodes, "EPISODE_NUMBER", [], {}).map(e => e.episodeNumber), [6, 30])
})

test("most recently watched first: ties and never watched shows go A to Z by title, never watched last", () => {
    const show = (id: number, title: string, lastWatched?: string): Show => ({ id, title, episode: 1, airDate: "2026-01-01", lastWatched })
    const shows = [
        show(10, "Zom 100"),
        show(11, "Kaiju No. 8", "2026-12-18T10:00:00Z"),
        show(12, "Akira"),
        show(13, "Mushishi", "2026-12-18T10:00:00Z"),
        show(14, "Blue Lock", "2026-12-19T09:00:00Z"),
        show(15, "Haikyu"),
    ]
    const ids = (history: Continuity_WatchHistory | null | undefined) =>
        sortContinueWatchingEpisodes(shows.map(episodeOf), "LAST_WATCHED_DESC", [], history).map(e => e.baseAnime?.id)
    // Blue Lock last watched; Kaiju and Mushishi at the same time (A to Z); then the never watched ones A to Z.
    assert.deepEqual(ids(historyOf(shows)), [14, 11, 13, 12, 15, 10])
    // A loaded but empty history: everything is a tie, A to Z (it used to come out Z to A).
    assert.deepEqual(ids({}), [12, 14, 15, 11, 13, 10])
    // Before the history has loaded: the server's order, unchanged, so the row doesn't reorder twice.
    assert.deepEqual(ids(undefined), [10, 11, 12, 13, 14, 15])
})
