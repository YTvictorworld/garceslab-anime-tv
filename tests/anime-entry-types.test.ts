import assert from "node:assert/strict"
import test from "node:test"
import type { AL_AnimeDetailsById_Media, AL_BaseAnime, Anime_Episode } from "../src/api/generated/types.ts"
import type { AnimeEntryAnime, AnimeEntryDetails, AnimeEntryEpisode } from "../src/features/anime-entry/domain/anime-entry-types.ts"
import { recommendedAnime } from "../src/features/anime-entry/domain/anime-entry-types.ts"

// The anime page's own copies of the server's objects (domain/anime-entry-types.ts): the anime and
// the episode fit the server's types both ways (the server's data comes in as it is, and the same
// objects go to the shared TV cards and the playback coordinator); AniList's details only come in.
// `npm run typecheck` checks these assignments.
const animeIn = (anime: AL_BaseAnime): AnimeEntryAnime => anime
const animeOut = (anime: AnimeEntryAnime): AL_BaseAnime => anime
const episodeIn = (episode: Anime_Episode): AnimeEntryEpisode => episode
const episodeOut = (episode: AnimeEntryEpisode): Anime_Episode => episode
const detailsIn = (details: AL_AnimeDetailsById_Media): AnimeEntryDetails => details

test("the anime page's types fit the server's, and missing recommendations are dropped", () => {
    const anime: AL_BaseAnime = { id: 21 }
    const episode: Anime_Episode = {
        type: "main", displayTitle: "Episode 6", episodeTitle: "", episodeNumber: 6, absoluteEpisodeNumber: 6,
        progressNumber: 6, isDownloaded: false, isInvalid: false, baseAnime: anime, _isNakamaEpisode: false,
        localFile: { path: "/a.mkv", name: "a.mkv", locked: false, ignored: false, mediaId: 21 },
    }
    assert.equal(animeOut(animeIn(anime)), anime)
    assert.equal(episodeOut(episodeIn(episode)), episode)
    const details = detailsIn({
        id: 21,
        recommendations: { edges: [{ node: { mediaRecommendation: { id: 5 } } }, { node: {} }, {}] },
    })
    assert.deepEqual(recommendedAnime(details.recommendations?.edges), [{ id: 5 }])
    assert.deepEqual(recommendedAnime(undefined), [])
})
