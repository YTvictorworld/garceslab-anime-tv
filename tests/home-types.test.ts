import assert from "node:assert/strict"
import test from "node:test"
import type { AL_BaseAnime, Anime_Episode, Anime_LibraryCollectionList } from "../src/api/generated/types.ts"
import type { HomeAnime, HomeContinueItem, HomeEpisode, HomeLibraryList } from "../src/features/home/domain/home-types.ts"
import { listMedia } from "../src/features/home/domain/home-types.ts"
import type { ContinueWatchingItem } from "../src/lib/continue-watching-order.ts"

// The home screen's own copies of the server's objects (domain/home-types.ts) must fit the
// server's types both ways: the server's data goes in as it is, and the same objects go to the
// shared TV cards and the stream starter. `npm run typecheck` checks these assignments.
const animeIn = (anime: AL_BaseAnime): HomeAnime => anime
const animeOut = (anime: HomeAnime): AL_BaseAnime => anime
const episodeIn = (episode: Anime_Episode): HomeEpisode => episode
const episodeOut = (episode: HomeEpisode): Anime_Episode => episode
const continueIn = (item: ContinueWatchingItem): HomeContinueItem => item
const continueOut = (item: HomeContinueItem): ContinueWatchingItem => item
const listIn = (list: Anime_LibraryCollectionList): HomeLibraryList => list

test("the home's types fit the server's both ways, and a list's missing anime are dropped", () => {
    const anime: AL_BaseAnime = { id: 21 }
    const episode: Anime_Episode = {
        type: "main", displayTitle: "Episode 6", episodeTitle: "", episodeNumber: 6, absoluteEpisodeNumber: 6,
        progressNumber: 6, isDownloaded: false, isInvalid: false, baseAnime: anime, _isNakamaEpisode: false,
        localFile: { path: "/a.mkv", name: "a.mkv", locked: false, ignored: false, mediaId: 21 },
    }
    assert.equal(animeOut(animeIn(anime)), anime)
    assert.equal(episodeOut(episodeIn(episode)), episode)
    const item: ContinueWatchingItem = { episode, sourceView: "library" }
    assert.equal(continueOut(continueIn(item)), item)
    const list = listIn({ type: "CURRENT", entries: [{ mediaId: 21, media: anime }, { mediaId: 22 }] })
    assert.deepEqual(listMedia(list), [anime])
})
