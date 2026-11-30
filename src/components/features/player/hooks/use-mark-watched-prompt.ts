import type { EpisodeCompletionState } from "@/lib/player/use-continuity-sync"
import { askMarkOnLeave, offerMarkOnNextEpisode, type PlaybackMarkState } from "@/lib/player/mark-watched"
import type { MobilePlaybackSource } from "@/lib/player/types"
import * as React from "react"

/** What the player's prompt card shows: a main choice, a second one, and Back / Cancel to stay. */
export type MarkWatchedChoice = {
    kicker: string
    title: string
    description: string
    confirmLabel: string
    onConfirm: () => void
    secondaryLabel: string
    onSecondary: () => void
    cancelLabel: string
}

type Options = {
    source: MobilePlaybackSource | null | undefined
    currentTime: number
    duration: number
    /** The ED start from AniSkip or the chapters (useSkipData), null without one. */
    endingStart: number | null | undefined
    completionState: EpisodeCompletionState
    markCompleted: () => void
    /** The profile setting "Ask to mark as watched when leaving". */
    askOnLeave: boolean
}

/**
 * Garceslab Anime: the player's explicit "mark as watched" choices
 * (docs/episode-progress.md). The rules are in mark-watched.ts; this reads the
 * player's state when a choice is needed, so it doesn't re-render the player.
 */
export function useMarkWatchedPrompt(options: Options) {
    const latest = React.useRef(options)
    latest.current = options

    const markState = React.useCallback((): PlaybackMarkState => {
        const { source, currentTime, duration, endingStart, completionState } = latest.current
        return {
            currentTime,
            duration,
            endingStart,
            completion: completionState,
            listProgress: source?.entryListData?.progress,
            episodeNumber: source?.episodeNumber ?? 0,
            markable: !!source && source.mediaId > 0 && source.episodeNumber > 0,
        }
    }, [])

    /** "Next episode" before the end: the two choices, or null to keep the plain confirmation. */
    const nextEpisodeChoice = React.useCallback((playNext: () => void, nextLabel: string): Omit<MarkWatchedChoice, "kicker" | "title"> | null => {
        if (!offerMarkOnNextEpisode(markState())) return null
        const episode = latest.current.source?.episodeNumber
        return {
            description: `Episode ${episode} isn't marked as watched yet. Start ${nextLabel} now?`,
            confirmLabel: "Mark as watched and continue",
            onConfirm: () => {
                latest.current.markCompleted()
                playNext()
            },
            secondaryLabel: "Continue without marking",
            onSecondary: playNext,
            cancelLabel: "Cancel",
        }
    }, [markState])

    /** Leaving near the end: "Mark episode N as watched?", or null to leave at once. */
    const leaveChoice = React.useCallback((leave: () => void): MarkWatchedChoice | null => {
        const state = markState()
        if (!askMarkOnLeave({ ...state, enabled: latest.current.askOnLeave })) return null
        const percent = Math.round(state.currentTime / state.duration * 100)
        return {
            kicker: "Leaving the episode",
            title: `Mark episode ${state.episodeNumber} as watched?`,
            description: `You watched ${percent} %. Episodes count as watched by themselves from 85 %.`,
            confirmLabel: "Yes, mark as watched",
            onConfirm: () => {
                latest.current.markCompleted()
                leave()
            },
            secondaryLabel: "No",
            onSecondary: leave,
            cancelLabel: "Keep watching",
        }
    }, [markState])

    // Stable: the player's Back handler depends on it.
    return React.useMemo(() => ({ nextEpisodeChoice, leaveChoice }), [leaveChoice, nextEpisodeChoice])
}
