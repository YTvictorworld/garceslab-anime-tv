/**
 * Garceslab Anime: when an episode counts as watched, and the explicit "mark
 * as watched" actions (docs/features/episode-progress.md). The automatic rule: an
 * episode is watched once playback reaches the start of its ending credits or
 * 85 %, whichever comes first; leaving earlier never marks it. These also decide when
 * the player offers to mark it anyway, and what marking an episode watched or
 * unwatched does to the list progress. Pure, so tests load it.
 */

/** Playback past this counts as watched by itself, unless the credits started earlier (use-continuity-sync.ts). */
export const AUTO_COMPLETION_RATIO = 0.85
/**
 * An "ending" (ED from AniSkip or the chapters) that starts before this share
 * of the runtime is not trusted as the credits: a recap or eyecatch chapter,
 * or AniSkip times for another cut of the episode. Then 85 % alone applies.
 */
export const ENDING_MIN_RATIO = 0.70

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

/** The ending's start when it can be trusted as the credits (last 30 % of the runtime), else null. */
export function trustedEndingStart(duration: number, endingStart: number | null | undefined): number | null {
    if (!(duration > 0) || endingStart == null || !Number.isFinite(endingStart)) return null
    if (endingStart < duration * ENDING_MIN_RATIO || endingStart >= duration) return null
    return endingStart
}

/**
 * Where an episode counts as watched by itself, in seconds: the start of its
 * ending credits (not the file's end: One Piece has a preview after them) or
 * 85 % of the runtime, whichever comes first.
 */
export function completionPoint(duration: number, endingStart: number | null | undefined): number {
    return completionReason(duration, endingStart).at
}

/** Which point marks the episode watched, and where: the credits when they start before 85 %. */
export function completionReason(duration: number, endingStart: number | null | undefined): { kind: "credits" | "85%"; at: number } {
    const fallback = duration * AUTO_COMPLETION_RATIO
    const credits = trustedEndingStart(duration, endingStart)
    return credits != null && credits < fallback ? { kind: "credits", at: credits } : { kind: "85%", at: fallback }
}

/** The debug line for the automatic save: which point fired. */
export function completionLogReason(currentTime: number, duration: number, endingStart: number | null | undefined): string {
    const reason = completionReason(duration, endingStart)
    return reason.kind === "credits"
        ? `credits reached at ${Math.round(currentTime)} s (${Math.round(currentTime / duration * 100)}%)`
        : `85% reached at ${Math.round(currentTime)} s`
}

/** Whether playback has reached the completion point (the automatic "watched" save). */
export function hasReachedCompletion(currentTime: number, duration: number, endingStart: number | null | undefined): boolean {
    if (!(duration > 0) || !Number.isFinite(currentTime)) return false
    return currentTime >= completionPoint(duration, endingStart)
}

export type CompletionMark = "idle" | "pending" | "saved" | "failed"

export type PlaybackMarkState = {
    currentTime: number
    duration: number
    /** The episode's ED start in seconds, null without skip data. */
    endingStart?: number | null
    /** The automatic save of this episode (useContinuitySync's completionState). */
    completion: CompletionMark
    /** The list progress as the player knows it (usePlayerWatchedEye). */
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
 * "Continue without marking" when the episode isn't watched yet: before
 * both the credits and 85 %.
 * Leaving the player never asks: before both points it just leaves.
 */
export function offerMarkOnNextEpisode(state: PlaybackMarkState): boolean {
    if (!state.markable || !(state.duration > 0) || isAlreadyMarked(state)) return false
    return !hasReachedCompletion(state.currentTime, state.duration, state.endingStart)
}

/**
 * The player's "Mark as watched" card: which button has focus when it opens.
 * Always the choice that doesn't mark, so a quick OK (or one that arrives
 * from the press that opened it) can't mark the episode by accident.
 */
export type MarkPromptButton = "confirm" | "secondary" | "cancel"
export const MARK_PROMPT_DEFAULT_FOCUS: MarkPromptButton = "secondary"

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

/**
 * What the user chose for the playing episode with the player's eye (or the
 * "Mark as watched and continue" card): the automatic save respects it.
 */
export type UserWatchedChoice = "none" | "marked" | "unmarked"

/**
 * Whether the automatic "watched" save goes now: once per episode, when
 * playback reaches the completion point (the credits or 85 %, first), and never
 * after the user marked or unmarked the episode during this playback. Leaving
 * the player is not a reason to save: before both points nothing is marked.
 */
export function autoCompletionDue(options: {
    currentTime: number
    duration: number
    endingStart: number | null | undefined
    alreadyRequested: boolean
    choice: UserWatchedChoice
}): boolean {
    if (options.alreadyRequested || options.choice !== "none") return false
    return hasReachedCompletion(options.currentTime, options.duration, options.endingStart)
}

/** The player's watched eye for the episode playing (usePlayerWatchedEye). */
export type PlayerEyeState = {
    sourceId: string
    mediaId: number
    episodeNumber: number
    /** The list progress as the player knows it. */
    progress: number
    choice: UserWatchedChoice
}

/** Whether the player shows the eye: list-tracked main episodes only, like the anime page's eye. */
export function playerEyeVisible(options: {
    mediaId: number | null | undefined
    episodeNumber: number | null | undefined
    /** Anime_Episode.type: "main", "special", "nc"; unknown counts as main. */
    episodeType?: string | null
    connected: boolean
    hasListData: boolean
    profilesEnforced: boolean
    hasProfile: boolean
}): boolean {
    if (!options.mediaId || options.mediaId <= 0 || !options.episodeNumber || options.episodeNumber <= 0) return false
    if (options.episodeType && options.episodeType !== "main") return false
    // Offline without the list: nothing to show or save against.
    if (!options.connected && !options.hasListData) return false
    if (options.profilesEnforced && !options.hasProfile) return false
    return true
}

/**
 * The eye of a new episode. The player copies the first episode's list data
 * into the next ones, so within one anime the progress the player already
 * knows (its own saves) wins over the copied value.
 */
export function playerEyeStart(
    previous: { state: PlayerEyeState; completion: CompletionMark } | null,
    source: { id: string; mediaId: number; episodeNumber: number; listProgress?: number | null },
): PlayerEyeState {
    const sameAnime = !!previous && previous.state.mediaId === source.mediaId
    const progress = sameAnime
        ? playerEyeProgress(previous.state, previous.completion)
        : Math.max(0, source.listProgress ?? 0)
    // The same episode again (a direct-play retry with a fresh link): the user's choice stands.
    const choice = sameAnime && previous.state.episodeNumber === source.episodeNumber ? previous.state.choice : "none"
    return { sourceId: source.id, mediaId: source.mediaId, episodeNumber: source.episodeNumber, progress, choice }
}

/** The list progress the eye shows: the automatic save counts once it is under way, unless the user unmarked. */
export function playerEyeProgress(state: PlayerEyeState, completion: CompletionMark): number {
    if ((completion === "pending" || completion === "saved") && state.choice !== "unmarked") {
        return Math.max(state.progress, state.episodeNumber)
    }
    return state.progress
}

export type PlayerEyeToggle = {
    /** What the press saves and says (same as the anime page's eye). */
    toggle: WatchedEyeToggle
    /** The eye right after the press (shown at once). */
    next: PlayerEyeState
    /** Unmarking drops the automatic save of this episode (queued, retrying or done). */
    cancelCompletion: boolean
}

/** OK on the player's eye: mark (progress N) or unmark (progress N - 1). */
export function playerEyeToggle(state: PlayerEyeState, completion: CompletionMark): PlayerEyeToggle {
    const toggle = watchedEyeToggle(state.episodeNumber, playerEyeProgress(state, completion))
    return {
        toggle,
        next: { ...state, progress: toggle.nextProgress, choice: toggle.watched ? "unmarked" : "marked" },
        cancelCompletion: toggle.watched,
    }
}

/** After a save failed: the eye as it was, and whether to queue again an automatic save the press dropped. */
export function playerEyeRollback(before: PlayerEyeState, completionBefore: CompletionMark, cancelled: boolean): { state: PlayerEyeState; requeueCompletion: boolean } {
    return {
        state: { ...before, progress: playerEyeProgress(before, completionBefore) },
        requeueCompletion: cancelled && completionBefore === "pending" && before.choice !== "unmarked",
    }
}

/** The name under the focused button, and the longer text read aloud. */
export function playerEyeLabels(episodeNumber: number, watched: boolean): { label: string; spokenLabel: string } {
    return watched
        ? { label: "Mark as unwatched", spokenLabel: `Episode ${episodeNumber} is watched. Mark as unwatched` }
        : { label: "Mark as watched", spokenLabel: `Episode ${episodeNumber} is not watched. Mark as watched` }
}
