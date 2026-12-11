/**
 * "Is this anime in my lists?": the profile's AniList list status of each
 * anime, from the raw collection (every list, custom lists too). Plain
 * TypeScript: search uses it to label its results.
 */

export type ListStatus = "CURRENT" | "PLANNING" | "COMPLETED" | "DROPPED" | "PAUSED" | "REPEATING"

/** The few fields of the raw collection (GET /api/v1/anilist/collection/raw) this needs. */
export type RawAnimeCollection = {
    MediaListCollection?: {
        lists?: Array<{
            status?: ListStatus
            isCustomList?: boolean
            entries?: Array<{ status?: ListStatus; progress?: number; media?: { id: number } }>
        }>
    }
}

/** An anime's place in the profile's lists. */
export type ListEntryStatus = {
    status: ListStatus
    /** Episodes watched (0 when none). */
    progress: number
}

const STATUS_NAMES: Record<ListStatus, string> = {
    CURRENT: "Watching",
    PLANNING: "Planning",
    COMPLETED: "Completed",
    DROPPED: "Dropped",
    PAUSED: "Paused",
    REPEATING: "Rewatching",
}

// The statuses where the episode reached says something: not Planning, not Completed.
const SHOWS_EPISODE = new Set<ListStatus>(["CURRENT", "REPEATING", "PAUSED", "DROPPED"])

/**
 * mediaId -> its list status. An anime in a status list and in custom lists
 * keeps the status list's entry (custom lists come after them and only add
 * anime that no status list has).
 */
export function listStatusByMediaId(collection: RawAnimeCollection | null | undefined): ReadonlyMap<number, ListEntryStatus> {
    const byId = new Map<number, ListEntryStatus>()
    const lists = collection?.MediaListCollection?.lists ?? []
    const ordered = [...lists.filter(list => !list?.isCustomList), ...lists.filter(list => list?.isCustomList)]
    for (const list of ordered) {
        for (const entry of list?.entries ?? []) {
            const id = entry?.media?.id
            const status = entry?.status ?? list?.status
            if (!id || !status || byId.has(id)) continue
            byId.set(id, { status, progress: entry.progress ?? 0 })
        }
    }
    return byId
}

/** "Watching · Ep 53", "Planning", "Completed": the label of an anime's list status. */
export function listStatusLabel(entry: ListEntryStatus): string {
    const name = STATUS_NAMES[entry.status] ?? entry.status
    return SHOWS_EPISODE.has(entry.status) && entry.progress > 0 ? `${name} · Ep ${entry.progress}` : name
}
