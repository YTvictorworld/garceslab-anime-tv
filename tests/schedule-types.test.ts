import assert from "node:assert/strict"
import test from "node:test"
import type { AL_AnimeCollection_MediaListCollection_Lists, Anime_ScheduleItem } from "../src/api/generated/types.ts"
import type { ScheduleCollectionList, ScheduleItem } from "../src/features/schedule/domain/schedule-days.ts"

// The schedule's own copy of the server's schedule item fits it both ways, and the server's
// collection lists fit the fallback's list type. `npm run typecheck` checks these assignments.
const fromServer = (item: Anime_ScheduleItem): ScheduleItem => item
const toServer = (item: ScheduleItem): Anime_ScheduleItem => item
const listFromServer = (list: AL_AnimeCollection_MediaListCollection_Lists): ScheduleCollectionList => list

test("the schedule's item type fits the server's both ways", () => {
    const item: Anime_ScheduleItem = { mediaId: 1, title: "A", time: "", image: "", episodeNumber: 2, isMovie: false, isSeasonFinale: false }
    assert.equal(toServer(fromServer(item)), item)
    const list: AL_AnimeCollection_MediaListCollection_Lists = { status: "CURRENT", entries: [] }
    assert.equal(listFromServer(list), list)
})
