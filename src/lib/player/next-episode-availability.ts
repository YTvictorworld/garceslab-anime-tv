/**
 * Garceslab Anime: which episode the player offers next, and whether it can
 * be played yet. A stream source has no episode list and AniList has no
 * episode count for an airing show, so "next" there comes from the airing
 * schedule (`nextAiringEpisode`): an episode before the one that airs next,
 * or one whose airing time has passed, has aired. An episode that hasn't
 * aired yet is never offered (issue #18). Pure, so tests load it directly.
 */

export type NextAiring = { episode: number; airingAt: number }

/** The last episode that has aired, when the schedule says; null when unknown. */
export function lastAiredEpisode(nextAiring: NextAiring | null | undefined, now: number): number | null {
    if (!nextAiring || !(nextAiring.episode > 0)) return null
    return nextAiring.airingAt > now ? nextAiring.episode - 1 : nextAiring.episode
}

/**
 * The natural next episode (no filler skipping), or null when there is none
 * to play:
 * - `listed`: the source's episode list; with `listedArePlayable` (files on
 *   disk) a listed episode plays whatever the schedule says.
 * - `total`: the anime's episode count, when known (null while airing).
 * - `nextAiring`: AniList's next airing episode, when airing.
 * - `now`: the current time in seconds (the unit of `airingAt`).
 */
export function naturalNextEpisodeNumber(options: {
    current: number | null | undefined
    listed?: readonly { episodeNumber: number }[] | null
    total?: number | null
    nextAiring?: NextAiring | null
    listedArePlayable?: boolean
    now: number
}): number | null {
    const { current, listed, total, nextAiring, listedArePlayable, now } = options
    if (current == null || !Number.isFinite(current)) return null
    const candidate = current + 1
    const isListed = !!listed && listed.some(e => e.episodeNumber === candidate)
    if (isListed && listedArePlayable) return candidate

    const lastAired = lastAiredEpisode(nextAiring, now)
    if (lastAired !== null && candidate > lastAired) return null
    if (isListed) return candidate
    if (total && total > 0) return candidate <= total ? candidate : null
    // No count: only the airing schedule says the episode exists.
    return lastAired !== null ? candidate : null
}

/**
 * The last episode "Skip filler and recaps" may land on: the episode count,
 * or the last aired one while the show airs.
 */
export function lastPlayableEpisode(total: number | null | undefined, nextAiring: NextAiring | null | undefined, now: number): number | null {
    const lastAired = lastAiredEpisode(nextAiring, now)
    const count = total && total > 0 ? total : null
    if (lastAired === null) return count
    return count === null ? lastAired : Math.min(count, lastAired)
}
