/**
 * One series' watch history, as the server's continuity routes answer it:
 * the player's own type, the fields of the server's Continuity_WatchHistoryItem
 * that resuming reads (the server's map is passed in as it is).
 */
export type WatchHistoryItem = {
    mediaId: number
    episodeNumber: number
    currentTime: number
    duration: number
}

/** The watch history by media id (the server's Continuity_WatchHistory). */
export type WatchHistory = Record<number, WatchHistoryItem>

/**
 * The saved position of one episode, as the server's per-episode route
 * answers it (the player's own copy of the server's Continuity_EpisodeProgress).
 * Unlike the watch history, which keeps only the last episode opened of a
 * series, every episode keeps its own row.
 */
export type EpisodeProgress = {
    episodeNumber: number
    positionSec: number
    /** Seconds; 0 when the player didn't know it. */
    duration: number
    /**
     * Watched to 90 % once; it stays true when the episode is watched again
     * from the start (see getSavedEpisodePosition for what it means then).
     */
    completed: boolean
    /** Unix seconds. */
    updatedAt: number
}

/** The per-episode positions by media id (the server's Continuity_EpisodeProgressByMedia). */
export type EpisodeProgressByMedia = Record<number, EpisodeProgress[]>

/**
 * A series' per-episode positions: its list, or `null`/`undefined` when the
 * server has none to give (an older server without the route, or not asked
 * yet). Either way the watch history is used instead.
 */
export type EpisodePositions = readonly EpisodeProgress[] | null | undefined

/**
 * When an episode resumes: from `minSeconds` (or `minRatio` of the episode)
 * in, and before `maxRatio`. Earlier or later, it starts from the beginning.
 */
export type ResumeRule = { minSeconds?: number; minRatio?: number; maxRatio: number }

/** Phones, Android TV and tvOS: 2 % to 90 % in. */
export const DEFAULT_RESUME_RULE: ResumeRule = { minRatio: 0.02, maxRatio: 0.9 }
/** webOS (and the other web TV builds): from 10 seconds in, to 90 %. */
export const WEB_TV_RESUME_RULE: ResumeRule = { minSeconds: 10, maxRatio: 0.9 }

/**
 * From this far into an episode it counts as watched: no progress bar, and
 * playing it starts from the beginning. The same 90 % as the server's
 * `completed` flag and the resume rules' `maxRatio`.
 */
export const WATCHED_RATIO = 0.9

/**
 * A rewatch of a `completed` episode left in this window resumes instead of
 * counting as watched: from the later of both resume rules' minimums (10 s
 * and 2 %) to the 90 % mark. Before it (at or near the start) a completed
 * episode still counts as watched.
 */
export const REWATCH_RESUME_MIN_SECONDS = 10
export const REWATCH_RESUME_MIN_RATIO = 0.02

/** The episode's saved position, and whether it counts as watched. */
export type SavedEpisodePosition = { positionSec: number; duration: number; watched: boolean }

/**
 * Where an episode was left: its own row when the server gave one, otherwise
 * the series' watch history when that is for this episode (an older server
 * without the per-episode route, or a position saved before the server kept
 * one per episode). null when nothing was saved for it. A row without the
 * episode's length (duration 0) takes the length from the watch history of
 * the same episode, when it has one.
 *
 * An episode counts as watched when it was left at 90 % or more, or when the
 * server marked it `completed` and its position is at or near the start
 * (before the rewatch window, see REWATCH_RESUME_MIN_SECONDS). A completed
 * episode watched again and left halfway (inside the window) is not watched:
 * it resumes there, with its progress bar.
 */
export function getSavedEpisodePosition(
    watchHistory: WatchHistory | null | undefined,
    source: { mediaId: number; episodeNumber: number },
    episodes?: EpisodePositions,
): SavedEpisodePosition | null {
    const row = episodes?.find(item => item.episodeNumber === source.episodeNumber)
    const item = watchHistory?.[source.mediaId]
    const historyForEpisode = item && item.episodeNumber === source.episodeNumber ? item : null
    if (row) {
        // A row saved without the episode's length (the player didn't know it yet) borrows it
        // from the watch history of the same episode, so it still resumes.
        const duration = row.duration > 0 ? row.duration : (historyForEpisode && historyForEpisode.duration > 0 ? historyForEpisode.duration : row.duration)
        return {
            positionSec: row.positionSec,
            duration,
            watched: reachedWatched(row.positionSec, duration) || (row.completed && !inRewatchWindow(row.positionSec, duration)),
        }
    }
    if (!historyForEpisode) return null
    const { currentTime, duration } = historyForEpisode
    return { positionSec: currentTime, duration, watched: reachedWatched(currentTime, duration) }
}

function reachedWatched(positionSec: number, duration: number): boolean {
    return duration > 0 && positionSec / duration >= WATCHED_RATIO
}

/** A completed episode's position that a rewatch resumes from (not at or near 0, under 90 %). */
function inRewatchWindow(positionSec: number, duration: number): boolean {
    if (!(duration > 0)) return false
    const ratio = positionSec / duration
    return positionSec >= REWATCH_RESUME_MIN_SECONDS && ratio >= REWATCH_RESUME_MIN_RATIO && ratio < WATCHED_RATIO
}

/**
 * Where "continue watching" picks up an episode: its saved position (see
 * getSavedEpisodePosition: its own row first, then the watch history) when
 * it is within `rule` and the episode isn't watched; otherwise null (start
 * from the beginning).
 */
export function getWatchHistoryResumePosition(
    watchHistory: WatchHistory | null | undefined,
    source: { mediaId: number; episodeNumber: number },
    rule: ResumeRule = DEFAULT_RESUME_RULE,
    episodes?: EpisodePositions,
): number | null {
    const saved = getSavedEpisodePosition(watchHistory, source, episodes)
    if (!saved || saved.watched || !(saved.duration > 0)) return null
    const ratio = saved.positionSec / saved.duration
    if (ratio >= rule.maxRatio) return null
    if (rule.minSeconds !== undefined && saved.positionSec < rule.minSeconds) return null
    if (rule.minRatio !== undefined && ratio < rule.minRatio) return null
    return saved.positionSec
}

/**
 * How far into the episode the resume position is, in percent (at least 1 so
 * the bar shows), or 0 when there is nothing to resume. A card's progress bar
 * uses it so the bar appears exactly when playing the card resumes.
 */
export function getWatchHistoryResumePercent(
    watchHistory: WatchHistory | null | undefined,
    source: { mediaId: number; episodeNumber: number },
    rule: ResumeRule = DEFAULT_RESUME_RULE,
    episodes?: EpisodePositions,
): number {
    const position = getWatchHistoryResumePosition(watchHistory, source, rule, episodes)
    const duration = getSavedEpisodePosition(watchHistory, source, episodes)?.duration ?? 0
    if (position === null || duration <= 0) return 0
    return Math.max(1, Math.round((position / duration) * 100))
}

/**
 * The progress bar of an episode card where it doesn't decide the resume
 * (the anime page's episode list, and Continue watching off webOS): the
 * saved position in percent, hidden (0) under 5 % and for a watched episode.
 */
export function getSavedEpisodePercent(
    watchHistory: WatchHistory | null | undefined,
    source: { mediaId: number; episodeNumber: number },
    episodes?: EpisodePositions,
): number {
    const saved = getSavedEpisodePosition(watchHistory, source, episodes)
    if (!saved || saved.watched || !saved.positionSec || !(saved.duration > 0)) return 0
    const percent = Math.round((saved.positionSec / saved.duration) * 100)
    if (percent > 90 || percent < 5) return 0
    return percent
}

/** Whole minutes left from the saved position to the end, or 0 without one. */
export function getSavedEpisodeMinutesLeft(
    watchHistory: WatchHistory | null | undefined,
    source: { mediaId: number; episodeNumber: number },
    episodes?: EpisodePositions,
): number {
    const saved = getSavedEpisodePosition(watchHistory, source, episodes)
    if (!saved || !saved.positionSec || !(saved.duration > 0)) return 0
    return Math.round((saved.duration - saved.positionSec) / 60)
}

/**
 * How long the player waits for an episode's own positions that are still on
 * their way before it decides where to resume (from the watch history alone,
 * as with an older server). Without it, a player opened before they arrived
 * decided from the watch history and kept that: in profile 3's case episode 6
 * started at 0 instead of 11:13.
 */
export const EPISODE_POSITIONS_WAIT_MS = 1500

/**
 * Milliseconds the resume decision still waits for the episode's own
 * positions: 0 to decide now (they arrived, aren't being asked for, or the
 * wait is over).
 */
export function episodePositionsWaitMs(loading: boolean, waitedMs: number, maxMs = EPISODE_POSITIONS_WAIT_MS): number {
    if (!loading) return 0
    return Math.max(0, maxMs - Math.max(0, waitedMs))
}
