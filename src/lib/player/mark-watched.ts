/**
 * Garceslab Anime: the explicit "mark as watched" actions (docs/episode-progress.md).
 * The automatic rule stays: an episode is watched once playback crosses 85 %.
 * These decide when the player offers to mark it anyway, and what marking an
 * episode watched or unwatched does to the list progress. Pure, so tests load it.
 */

/** Playback past this counts as watched by itself (use-continuity-sync.ts). */
export const AUTO_COMPLETION_RATIO = 0.85
/** Leaving the player from here on asks whether to mark the episode watched. */
export const ASK_ON_LEAVE_FROM_RATIO = 0.70
/** An ending that starts before half the episode, or longer than this before its end, isn't the ending. */
const ENDING_MIN_RATIO = 0.5
const ENDING_MAX_LEAD_SECONDS = 180

/** Whether the profile's list already counts the episode as watched. */
export function isEpisodeWatched(progress: number | null | undefined, episodeNumber: number): boolean {
    return episodeNumber > 0 && (progress ?? 0) >= episodeNumber
}

/** The list progress after "Mark as watched" (list progress is a count: earlier episodes count too). */
export function progressAfterMarkWatched(episodeNumber: number): number {
    return Math.max(0, Math.floor(episodeNumber))
}

/** The list progress after "Mark as unwatched": the episodes before it stay watched. */
export function progressAfterMarkUnwatched(episodeNumber: number): number {
    return Math.max(0, Math.floor(episodeNumber) - 1)
}

/** Whether the ending (ED from AniSkip or the chapters) has started. */
export function hasEndingStarted(currentTime: number, duration: number, endingStart: number | null | undefined): boolean {
    if (!(duration > 0) || endingStart == null || !Number.isFinite(endingStart)) return false
    if (endingStart < duration * ENDING_MIN_RATIO || duration - endingStart > ENDING_MAX_LEAD_SECONDS) return false
    return currentTime >= endingStart
}

export type CompletionMark = "idle" | "pending" | "saved" | "failed"

export type PlaybackMarkState = {
    currentTime: number
    duration: number
    /** The episode's ED start in seconds, null without skip data. */
    endingStart?: number | null
    /** The 85 % save of this episode (useContinuitySync's completionState). */
    completion: CompletionMark
    /** The list progress when the episode started. */
    listProgress?: number | null
    episodeNumber: number
    /** A regular anime episode (has an AniList id and a main episode number). */
    markable: boolean
}

/** The episode is watched or is being saved as watched: nothing to offer. */
export function isAlreadyMarked(state: Pick<PlaybackMarkState, "completion" | "listProgress" | "episodeNumber">): boolean {
    return state.completion === "saved" || state.completion === "pending" || isEpisodeWatched(state.listProgress, state.episodeNumber)
}

/**
 * "Next episode" before the end: offer "Mark as watched and continue" next to
 * "Continue without marking" when the episode isn't watched yet (below 85 %).
 */
export function offerMarkOnNextEpisode(state: PlaybackMarkState): boolean {
    if (!state.markable || !(state.duration > 0) || isAlreadyMarked(state)) return false
    return state.currentTime / state.duration < AUTO_COMPLETION_RATIO
}

/**
 * Leaving the player (Back, Stop): ask "Mark episode N as watched?" between
 * 70 % and 85 %, or once the ending has started (below 85 %; past it the
 * episode is saved by itself). Off with the profile setting.
 */
export function askMarkOnLeave(state: PlaybackMarkState & { enabled: boolean }): boolean {
    if (!state.enabled || !state.markable || !(state.duration > 0) || isAlreadyMarked(state)) return false
    const ratio = state.currentTime / state.duration
    if (ratio >= AUTO_COMPLETION_RATIO) return false
    return ratio >= ASK_ON_LEAVE_FROM_RATIO || hasEndingStarted(state.currentTime, state.duration, state.endingStart)
}

export type EpisodeListAction = {
    kind: "watched" | "unwatched"
    label: string
    /** The list progress it saves. */
    progress: number
    /** What it does, in words. */
    detail: string
}

/**
 * The quick action on an episode card: "Mark as watched" for an unwatched
 * episode, "Mark as unwatched" for a watched one, with the progress it saves.
 */
export function episodeListAction(options: {
    episodeNumber: number
    /** The list progress; unknown counts as not watched. */
    progress?: number | null
    totalEpisodes?: number | null
}): EpisodeListAction | null {
    const { episodeNumber, progress, totalEpisodes } = options
    if (!(episodeNumber > 0)) return null
    const of = totalEpisodes && totalEpisodes > 0 ? ` of ${totalEpisodes}` : ""
    if (isEpisodeWatched(progress, episodeNumber)) {
        const next = progressAfterMarkUnwatched(episodeNumber)
        const later = (progress ?? 0) > episodeNumber ? ` Episodes ${episodeNumber + 1}–${progress} count as unwatched too.` : ""
        return {
            kind: "unwatched",
            label: "Mark as unwatched",
            progress: next,
            detail: `Progress goes back to ${next}${of}.${later}`,
        }
    }
    const next = progressAfterMarkWatched(episodeNumber)
    // Unknown progress (a Continue watching card): no claim about the earlier episodes.
    const earlier = progress != null && episodeNumber - progress > 1 ? ` Episodes ${progress + 1}–${episodeNumber - 1} count as watched too.` : ""
    return {
        kind: "watched",
        label: "Mark as watched",
        progress: next,
        detail: `Progress becomes ${next}${of}.${earlier}`,
    }
}

export type WatchedEyeToggle = {
    /** The state the eye shows now. */
    watched: boolean
    /** The list progress a press saves. */
    nextProgress: number
    /** The button's label (webOS Audio Guidance reads it). */
    label: string
    /** A short note when the press changes more than this one episode, else null. */
    toast: string | null
}

/**
 * The eye button at the end of an episode row on the anime page: open eye =
 * watched (progress >= N), slashed eye = not watched. A press marks it
 * watched (progress = N) or unwatched (progress = N - 1). List progress is a
 * count, so that can change other episodes too; then a toast says which.
 */
export function watchedEyeToggle(episodeNumber: number, progress: number | null | undefined): WatchedEyeToggle {
    const current = Math.max(0, progress ?? 0)
    if (isEpisodeWatched(current, episodeNumber)) {
        const nextProgress = progressAfterMarkUnwatched(episodeNumber)
        return {
            watched: true,
            nextProgress,
            label: `Mark episode ${episodeNumber} as unwatched`,
            toast: current > episodeNumber
                ? `Episode ${episodeNumber} and later marked unwatched (progress ${nextProgress})`
                : null,
        }
    }
    const nextProgress = progressAfterMarkWatched(episodeNumber)
    const from = current + 1
    return {
        watched: false,
        nextProgress,
        label: `Mark episode ${episodeNumber} as watched`,
        toast: episodeNumber > from ? `Marked ${from}–${episodeNumber} as watched` : null,
    }
}

/** How the eye looks: open and bright when watched, slashed and dimmed when not. */
export function watchedEyeLook(watched: boolean): { icon: "eye" | "eye-off-outline"; dimmed: boolean } {
    return watched ? { icon: "eye", dimmed: false } : { icon: "eye-off-outline", dimmed: true }
}

/**
 * OK on a Continue watching card (webOS), the one card with actions: cards would be
 * clicked on key down, and again on every key repeat while held, so the
 * press is decided when OK is released: a tap plays as before, a hold (the
 * key repeated at least once) opens the actions instead.
 */
export type CardOkKey = "press" | "actions"

export function cardOkAction(repeats: number): CardOkKey {
    return repeats >= 1 ? "actions" : "press"
}
