import { formatAiringTime } from "../../components/tv/tv-upcoming-episodes.ts"
// The episode tags feature's public contracts; not its @/features/episode-tags
// root, which node --test can't load (it re-exports React components).
import { type EpisodeTagMap, type NextEpisodePlan, planNextEpisode } from "../../features/episode-tags/contracts/index.ts"

/**
 * Garceslab Anime: which episode the player offers next, and whether it can
 * be played yet. A stream source has no episode list and AniList has no
 * episode count for an airing show, so "next" there comes from the airing
 * schedule (`nextAiringEpisode`): an episode before the one that airs next,
 * or one whose airing time has passed, has aired. An episode that hasn't
 * aired yet is never offered (issue #18): the player shows when it airs
 * instead. Pure, so tests load it directly.
 */

export type NextAiring = { episode: number; airingAt: number }

/** The last episode that has aired, when the schedule says; null when unknown. */
export function lastAiredEpisode(nextAiring: NextAiring | null | undefined, now: number): number | null {
    if (!nextAiring || !(nextAiring.episode > 0)) return null
    return nextAiring.airingAt > now ? nextAiring.episode - 1 : nextAiring.episode
}

/**
 * The natural next episode (no filler skipping) when it can be played, else
 * null. See nextEpisodeOffer for the options.
 */
export function naturalNextEpisodeNumber(options: {
    current: number | null | undefined
    listed?: readonly { episodeNumber: number }[] | null
    total?: number | null
    nextAiring?: NextAiring | null
    listedArePlayable?: boolean
    now: number
}): number | null {
    const offer = nextEpisodeOffer({ ...options, skipFiller: false })
    return offer?.kind === "play" ? offer.plan.episodeNumber : null
}

/**
 * What the player offers after this episode:
 * - `play`: the episode to play next (with what Skip filler and recaps skips);
 * - `airs`: it hasn't aired yet; `airingAt` (seconds) when the schedule says;
 * - null: there is none (a finished show's last episode) or nothing is known.
 * With Skip filler and recaps on, the target is the next episode that isn't
 * filler or recap; when that one hasn't aired, it's `airs`, never an aired
 * filler episode instead (#18).
 */
export type NextEpisodeOffer =
    | { kind: "play"; plan: NextEpisodePlan }
    | { kind: "airs"; episodeNumber: number; airingAt: number | null }

/**
 * - `listed`: the source's episode list; with `listedArePlayable` (files on
 *   disk) a listed episode plays whatever the schedule says.
 * - `total`: the anime's episode count, when known (null while airing).
 * - `nextAiring`: AniList's next airing episode, when airing.
 * - `now`: the current time in seconds (the unit of `airingAt`).
 */
export function nextEpisodeOffer(options: {
    current: number | null | undefined
    listed?: readonly { episodeNumber: number }[] | null
    total?: number | null
    nextAiring?: NextAiring | null
    listedArePlayable?: boolean
    now: number
    tags?: EpisodeTagMap | null
    skipFiller?: boolean
    /** Downloaded episodes Skip filler may land on (see planNextEpisode). */
    available?: ReadonlySet<number> | null
}): NextEpisodeOffer | null {
    const { current, listed, total, nextAiring, listedArePlayable, now, tags, skipFiller, available } = options
    if (current == null || !Number.isFinite(current)) return null
    const candidate = current + 1
    const plan = (natural: number) => planNextEpisode({
        current,
        natural,
        tags,
        skipFiller: !!skipFiller,
        lastEpisode: total,
        available,
    })
    const isListed = !!listed && listed.some(e => e.episodeNumber === candidate)
    if (isListed && listedArePlayable) {
        const playable = plan(candidate)
        return playable && { kind: "play", plan: playable }
    }

    const lastAired = lastAiredEpisode(nextAiring, now)
    // Whether the next episode exists at all, aired or not.
    const exists = isListed
        || (total && total > 0
            ? candidate <= total
            : lastAired !== null && candidate <= Math.max(lastAired, nextAiring!.episode))
    if (!exists) return null
    const target = plan(candidate)
    if (!target) return null
    if (lastAired === null || target.episodeNumber <= lastAired) return { kind: "play", plan: target }
    return {
        kind: "airs",
        episodeNumber: target.episodeNumber,
        airingAt: nextAiring && target.episodeNumber === nextAiring.episode ? nextAiring.airingAt : null,
    }
}

/**
 * The note the TV player shows instead of the Up next card when the next
 * episode hasn't aired: "Episode 1128 airs Sun, Dec 7, 9:30 AM", in the
 * Schedule's time zone (`timeZone`, else the TV's), or "Episode 1130 hasn't
 * aired yet" when the schedule doesn't say when.
 */
export function upNextAiringNote(offer: { episodeNumber: number; airingAt: number | null }, timeZone?: string): string {
    const label = `Episode ${offer.episodeNumber}`
    return offer.airingAt ? `${label} airs ${formatAiringTime(offer.airingAt, timeZone)}` : `${label} hasn't aired yet`
}
