import type {
    AL_BaseAnime,
    Anime_Episode,
    Anime_LibraryCollectionEntry,
    Continuity_WatchHistory,
} from "@/api/generated/types"
import type { ContinueWatchingSorting } from "@/lib/theme-settings"

// Pure (no react-native, no lodash) so the order of the Continue watching row and the hero
// can be tested with node:test (tests/continue-watching-order.test.ts).

export type ContinueWatchingSourceView = "library" | "torrentstream" | "onlinestream"

export type ContinueWatchingItem = {
    episode: Anime_Episode
    sourceView: ContinueWatchingSourceView
}

type SortKey = string | number | null | undefined

function compareKeys(left: SortKey, right: SortKey): number {
    // Like lodash's sortBy: missing values go last, the rest ascending.
    const leftMissing = left === null || left === undefined
    const rightMissing = right === null || right === undefined
    if (leftMissing || rightMissing) return leftMissing === rightMissing ? 0 : leftMissing ? 1 : -1
    if (left < right) return -1
    if (left > right) return 1
    return 0
}

/** A stable ascending sort by `key` into a new array, like lodash's sortBy. */
function sortBy<T>(items: T[], key: (item: T) => SortKey): T[] {
    return items
        .map((item, index) => ({ item, index, value: key(item) }))
        .sort((left, right) => compareKeys(left.value, right.value) || left.index - right.index)
        .map(entry => entry.item)
}

export function getCurrentAnimeEpisodeCount(media: AL_BaseAnime | undefined) {
    const nextAiringEpisode = media?.nextAiringEpisode?.episode
    if (nextAiringEpisode) {
        return Math.max(0, nextAiringEpisode - 1)
    }

    return media?.episodes ?? 0
}

export function getAnimeUnwatchedCount(entry: Anime_LibraryCollectionEntry) {
    if (entry.libraryData?.mainFileCount) return entry.libraryData.unwatchedCount
    if (entry.nakamaLibraryData?.mainFileCount) return entry.nakamaLibraryData.unwatchedCount

    return Math.max(0, getCurrentAnimeEpisodeCount(entry.media) - (entry.listData?.progress ?? 0))
}

const FAR_FUTURE = new Date(9999, 0, 1).toISOString()
const FAR_PAST = new Date(1000, 0, 1).toISOString()

export function sortContinueWatchingEpisodes(
    entries: Anime_Episode[] | null | undefined,
    sorting: ContinueWatchingSorting,
    libraryEntries: Anime_LibraryCollectionEntry[] | null | undefined,
    watchHistory: Continuity_WatchHistory | null | undefined,
) {
    if (!entries) return []
    let arr = sortBy([...entries], episode => episode.displayTitle)
    const entryOf = (episode: Anime_Episode) => libraryEntries?.find(item => item.mediaId === episode.baseAnime?.id)
    const lastWatched = (episode: Anime_Episode, fallback: string) => episode.baseAnime?.id
        ? watchHistory?.[episode.baseAnime.id]?.timeUpdated || fallback
        : fallback

    // continue watching uses anime entry context so the card row matches web ordering
    if (sorting === "EPISODE_NUMBER") arr = sortBy(arr, episode => episode.episodeNumber)
    if (sorting === "EPISODE_NUMBER_DESC") arr = sortBy(arr, episode => episode.episodeNumber).reverse()
    if (sorting === "AIRDATE") arr = sortBy(arr, episode => episode.episodeMetadata?.airDate || FAR_FUTURE)
    if (sorting === "AIRDATE_DESC") arr = sortBy(arr, episode => episode.episodeMetadata?.airDate || FAR_PAST).reverse()

    if (sorting === "UNWATCHED_EPISODES") {
        arr = sortBy(arr, episode => {
            const entry = entryOf(episode)
            return entry ? getAnimeUnwatchedCount(entry) || 999999 : 999999
        })
    }
    if (sorting === "UNWATCHED_EPISODES_DESC") {
        arr = sortBy(arr, episode => {
            const entry = entryOf(episode)
            return entry ? getAnimeUnwatchedCount(entry) : 0
        }).reverse()
    }

    if (sorting === "SCORE") arr = sortBy(arr, episode => entryOf(episode)?.listData?.score || 999999)
    if (sorting === "SCORE_DESC") arr = sortBy(arr, episode => entryOf(episode)?.listData?.score || 0).reverse()

    if (sorting === "START_DATE") arr = sortBy(arr, episode => entryOf(episode)?.listData?.startedAt || FAR_FUTURE)
    if (sorting === "START_DATE_DESC") arr = sortBy(arr, episode => entryOf(episode)?.listData?.startedAt || FAR_PAST).reverse()

    if (sorting === "LAST_WATCHED") arr = sortBy(arr, episode => lastWatched(episode, FAR_FUTURE))
    if (sorting === "LAST_WATCHED_DESC") arr = sortBy(arr, episode => lastWatched(episode, FAR_PAST)).reverse()

    return arr
}

export type ContinueWatchingInput = {
    /** The library's continue watching episodes (`continueWatchingList`). */
    libraryEpisodes: Anime_Episode[] | null | undefined
    /** The streaming continue watching episodes (`stream.continueWatchingList`). */
    streamEpisodes: Anime_Episode[] | null | undefined
    /** Where a library episode without a local file opens. */
    fallbackStreamView: ContinueWatchingSourceView
    sorting: ContinueWatchingSorting
    libraryEntries: Anime_LibraryCollectionEntry[] | null | undefined
    watchHistory: Continuity_WatchHistory | null | undefined
    showAdultContent: boolean | null | undefined
}

/**
 * The Continue watching row (and the home hero's first slides): one episode per show, a local
 * file winning over a stream, in the theme's order, without adult shows unless they are on.
 */
export function buildContinueWatchingList(input: ContinueWatchingInput): ContinueWatchingItem[] {
    const deduped = new Map<number, ContinueWatchingItem>()

    const registerEpisode = (episode: Anime_Episode | null | undefined, sourceView: ContinueWatchingSourceView) => {
        const mediaId = episode?.baseAnime?.id
        if (!episode || !mediaId) return

        const item: ContinueWatchingItem = {
            episode,
            sourceView: episode.localFile?.path ? "library" : sourceView,
        }

        const existing = deduped.get(mediaId)
        if (!existing || (existing.sourceView !== "library" && item.sourceView === "library")) {
            deduped.set(mediaId, item)
        }
    }

    for (const episode of input.libraryEpisodes ?? []) registerEpisode(episode, input.fallbackStreamView)
    for (const episode of input.streamEpisodes ?? []) registerEpisode(episode, "torrentstream")

    const list = Array.from(deduped.values())
    const sortedEpisodes = sortContinueWatchingEpisodes(
        list.map(item => item.episode),
        input.sorting,
        input.libraryEntries,
        input.watchHistory,
    )
    const orderByMediaId = new Map<number, number>()
    sortedEpisodes.forEach((episode, index) => {
        const mediaId = episode.baseAnime?.id
        if (mediaId) orderByMediaId.set(mediaId, index)
    })

    list.sort((left, right) => {
        const leftOrder = left.episode.baseAnime?.id ? orderByMediaId.get(left.episode.baseAnime.id) ?? 0 : 0
        const rightOrder = right.episode.baseAnime?.id ? orderByMediaId.get(right.episode.baseAnime.id) ?? 0 : 0
        return leftOrder - rightOrder
    })

    if (!input.showAdultContent) {
        return list.filter(item => item.episode.baseAnime?.isAdult === false)
    }

    return list
}
