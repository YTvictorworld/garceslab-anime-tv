import assert from "node:assert/strict"
import test from "node:test"
import type {
    AL_AnimeCollection,
    AL_AnimeCollection_MediaListCollection_Lists,
    AL_AnimeCollection_MediaListCollection_Lists_Entries,
    AL_BaseAnime,
    AL_MediaTagMap,
    Anime_EntryListData,
    ProfileFavourite,
} from "../src/api/generated/types.ts"
import type {
    MyListsAnime,
    MyListsCollection,
    MyListsEntry,
    MyListsEntryListData,
    MyListsFavourite,
    MyListsList,
    MyListsTagMap,
} from "../src/features/my-lists/domain/my-lists-types.ts"

// The My Lists screen's own copies of the server's objects (domain/my-lists-types.ts) must fit the
// server's types both ways: the server's lists go in as they are, and the same objects go to the
// shared TV shelf and the list filters. `npm run typecheck` checks these assignments.
const animeIn = (anime: AL_BaseAnime): MyListsAnime => anime
const animeOut = (anime: MyListsAnime): AL_BaseAnime => anime
const entryIn = (entry: AL_AnimeCollection_MediaListCollection_Lists_Entries): MyListsEntry => entry
const entryOut = (entry: MyListsEntry): AL_AnimeCollection_MediaListCollection_Lists_Entries => entry
const listIn = (list: AL_AnimeCollection_MediaListCollection_Lists): MyListsList => list
const listOut = (list: MyListsList): AL_AnimeCollection_MediaListCollection_Lists => list
const collectionIn = (collection: AL_AnimeCollection): MyListsCollection => collection
const tagsIn = (tags: AL_MediaTagMap): MyListsTagMap => tags
const tagsOut = (tags: MyListsTagMap): AL_MediaTagMap => tags
const listDataIn = (data: Anime_EntryListData): MyListsEntryListData => data
const listDataOut = (data: MyListsEntryListData): Anime_EntryListData => data
const favouriteIn = (favourite: ProfileFavourite): MyListsFavourite => favourite
const favouriteOut = (favourite: MyListsFavourite): ProfileFavourite => favourite

test("my-lists' types fit the server's both ways", () => {
    const anime: AL_BaseAnime = { id: 21 }
    const entry: AL_AnimeCollection_MediaListCollection_Lists_Entries = { id: 1, media: anime, status: "CURRENT", progress: 3 }
    const list: AL_AnimeCollection_MediaListCollection_Lists = { status: "CURRENT", entries: [entry] }
    assert.equal(animeOut(animeIn(anime)), anime)
    assert.equal(entryOut(entryIn(entry)), entry)
    assert.equal(listOut(listIn(list)), list)
    assert.equal(collectionIn({ MediaListCollection: { lists: [list] } }).MediaListCollection?.lists?.[0], list)
    const tags: AL_MediaTagMap = { 21: ["Action"] }
    assert.equal(tagsOut(tagsIn(tags)), tags)
    const data: Anime_EntryListData = { progress: 3, status: "CURRENT" }
    assert.equal(listDataOut(listDataIn(data)), data)
    const favourite: ProfileFavourite = { kind: "ANIME", refId: 21, position: 0, createdAt: 1, media: anime }
    assert.equal(favouriteOut(favouriteIn(favourite)), favourite)
})
