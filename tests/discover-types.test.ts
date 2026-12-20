import assert from "node:assert/strict"
import test from "node:test"
import type { AL_BaseAnime } from "../src/api/generated/types.ts"
import type { DiscoverAnime } from "../src/features/discover/domain/discover-anime.ts"
import { presentAnime } from "../src/features/discover/domain/discover-anime.ts"

// Discover's own copy of the server's anime (domain/discover-anime.ts) must fit the server's type
// both ways: the server's lists go in as they are, and the same objects go to the shared TV cards
// (which take AL_BaseAnime). `npm run typecheck` checks these assignments.
const fromServer = (anime: AL_BaseAnime): DiscoverAnime => anime
const toServer = (anime: DiscoverAnime): AL_BaseAnime => anime

test("Discover's anime type fits the server's both ways, and missing entries are dropped", () => {
    const anime: AL_BaseAnime = { id: 21, title: { romaji: "One Piece" }, nextAiringEpisode: { airingAt: 1, episode: 2, timeUntilAiring: 3 } }
    assert.equal(toServer(fromServer(anime)), anime)
    assert.deepEqual(presentAnime([anime, null, undefined]), [anime])
    assert.equal(presentAnime(undefined), undefined)
})
