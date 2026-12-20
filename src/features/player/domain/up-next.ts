/**
 * Garceslab Anime: when the TV player shows its "Up next" card, Netflix-style.
 * The card comes up while the episode still plays:
 * - when the ending starts: the ED from chapters or AniSkip, or else a
 *   next-episode Preview chapter, when it sits near the end of the episode;
 * - without either, in the last 90 seconds: an anime episode's last minute
 *   and a half is its ending credits and preview (One Piece: ~2 min of
 *   credits, then the preview), so the card shows during the credits and
 *   not after them;
 * - at the latest in the last 20 seconds (an ED that ends early);
 * - never in the first half, and never during the opening.
 * Its countdown plays the next episode. "Watch credits" hides it until the
 * episode ends, when it comes back once more. Pure, so tests load it directly.
 */

/** The card shows this long before the end at the latest. */
export const UP_NEXT_LEAD_SECONDS = 20
/** Without skip data or chapters, the card shows this long before the end. */
export const UP_NEXT_FALLBACK_LEAD_SECONDS = 90
/** Countdown when the card comes up before the end. */
export const UP_NEXT_COUNTDOWN_SECONDS = 15
/** Countdown when it comes up at the end (after "Watch credits"). */
export const UP_NEXT_END_COUNTDOWN_SECONDS = 10
/** An ED that starts earlier than this before the end isn't "the end" (a long post-credits part). */
export const UP_NEXT_MAX_OUTRO_LEAD_SECONDS = 180
/** The card never comes up in the first half (short files, bad durations). */
const MIN_PROGRESS = 0.5
/** At the end, as the player has always required. */
const END_PROGRESS = 0.97

export type UpNextStage = "early" | "end"

/** Whether `outroStart` is a usable "the ending starts here" for this file. */
function usableOutroStart(outroStart: number | null | undefined, duration: number): outroStart is number {
    return outroStart != null
        && Number.isFinite(outroStart)
        && outroStart >= duration * MIN_PROGRESS
        && outroStart < duration
        && duration - outroStart <= UP_NEXT_MAX_OUTRO_LEAD_SECONDS
}

export function upNextStage(options: {
    currentTime: number
    duration: number
    eofReached: boolean
    /** Where the ending (or else the preview) starts, in seconds; null without skip data or chapters. */
    outroStart?: number | null
    /** Where the opening ends, in seconds, when known: no card before it. */
    openingEnd?: number | null
    /** "Watch credits" was chosen: nothing until the end. */
    dismissedEarly?: boolean
}): UpNextStage | null {
    const { currentTime, duration, eofReached, outroStart, openingEnd, dismissedEarly } = options
    if (!(duration > 0) || !Number.isFinite(duration)) return null
    const progress = currentTime / duration
    if (eofReached && progress >= END_PROGRESS) return "end"
    if (dismissedEarly || !(currentTime > 0) || progress < MIN_PROGRESS) return null
    if (openingEnd != null && Number.isFinite(openingEnd) && currentTime < openingEnd) return null

    const remaining = duration - currentTime
    if (remaining <= UP_NEXT_LEAD_SECONDS) return "early"
    if (usableOutroStart(outroStart, duration)) return currentTime >= outroStart ? "early" : null
    return remaining <= UP_NEXT_FALLBACK_LEAD_SECONDS ? "early" : null
}

export function upNextCountdownSeconds(stage: UpNextStage): number {
    return stage === "early" ? UP_NEXT_COUNTDOWN_SECONDS : UP_NEXT_END_COUNTDOWN_SECONDS
}

/**
 * Whether the card may run at all, whatever the time: auto next on, a next
 * episode that can be played (for an airing show, one that has aired), not
 * paused by the user (a file that ended reports paused), no picture in
 * picture, and not already played or cancelled for good for this episode.
 */
export function upNextAllowed(options: {
    autoNextEnabled: boolean
    canAutoAdvance: boolean
    paused: boolean
    eofReached: boolean
    isPiPActive: boolean
    /** The countdown already played the next episode. */
    triggered: boolean
    /** Cancelled at the end: not again for this episode. */
    dismissedForGood: boolean
}): boolean {
    const { autoNextEnabled, canAutoAdvance, paused, eofReached, isPiPActive, triggered, dismissedForGood } = options
    if (!autoNextEnabled || !canAutoAdvance || isPiPActive) return false
    if (paused && !eofReached) return false
    return !triggered && !dismissedForGood
}

/**
 * Whether the TV shows the "Episode N airs ..." note instead of the card: at
 * the same moment the card would come up (auto next on, not paused, no
 * picture in picture, same timing), when the next episode hasn't aired. It
 * can't be cancelled, so "Watch credits" and Cancel don't apply.
 */
export function upNextNoteShown(options: {
    autoNextEnabled: boolean
    paused: boolean
    eofReached: boolean
    isPiPActive: boolean
    currentTime: number
    duration: number
    outroStart?: number | null
    openingEnd?: number | null
}): boolean {
    const { autoNextEnabled, paused, eofReached, isPiPActive, currentTime, duration, outroStart, openingEnd } = options
    const allowed = upNextAllowed({
        autoNextEnabled,
        canAutoAdvance: true,
        paused,
        eofReached,
        isPiPActive,
        triggered: false,
        dismissedForGood: false,
    })
    return allowed && upNextStage({ currentTime, duration, eofReached, outroStart, openingEnd }) !== null
}
