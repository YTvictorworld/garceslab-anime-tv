import { type EpisodeCompletionState } from "../../application/use-continuity-sync"
import { offerMarkOnNextEpisode, type PlaybackMarkState } from "../../domain/mark-watched"
import type { MobilePlaybackSource } from "@/lib/player/types"
import * as React from "react"

/** What the player's prompt card shows: a main choice, a second one, and Back / Cancel to stay. */
export type MarkWatchedChoice = {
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
    /** The list progress as the player knows it (usePlayerWatchedEye), so the eye and the card agree. */
    listProgress: number | null | undefined
    markCompleted: () => void
}

/**
 * Garceslab Anime: the player's "Mark as watched and continue" choice
 * (docs/features/episode-progress.md). The rules are in mark-watched.ts; this reads the
 * player's state when a choice is needed, so it doesn't re-render the player.
 * Leaving the player never asks: before the credits and 85 % it just leaves, unmarked.
 */
export function useMarkWatchedPrompt(options: Options) {
    const latest = React.useRef(options)
    latest.current = options

    /** "Next episode" before the credits and 85 %: the two choices, or null to keep the plain confirmation. */
    const nextEpisodeChoice = React.useCallback((playNext: () => void, nextLabel: string): MarkWatchedChoice | null => {
        const { source, currentTime, duration, endingStart, completionState, listProgress } = latest.current
        const state: PlaybackMarkState = {
            currentTime,
            duration,
            endingStart,
            completion: completionState,
            listProgress,
            episodeNumber: source?.episodeNumber ?? 0,
            markable: !!source && source.mediaId > 0 && source.episodeNumber > 0,
        }
        if (!offerMarkOnNextEpisode(state)) return null
        return {
            description: `Episode ${state.episodeNumber} isn't marked as watched yet. Start ${nextLabel} now?`,
            confirmLabel: "Mark as watched and continue",
            onConfirm: () => {
                latest.current.markCompleted()
                playNext()
            },
            secondaryLabel: "Continue without marking",
            onSecondary: playNext,
            cancelLabel: "Cancel",
        }
    }, [])

    // Stable: the player's handlers depend on it.
    return React.useMemo(() => ({ nextEpisodeChoice }), [nextEpisodeChoice])
}
