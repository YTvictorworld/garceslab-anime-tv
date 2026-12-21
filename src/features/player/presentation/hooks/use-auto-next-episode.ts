import { upNextAllowed, upNextCountdownSeconds, upNextStage } from "../../domain/up-next"
import { type CountdownState, createUpNextCountdown } from "../../domain/up-next-countdown"
import React from "react"
import { AUTO_NEXT_COUNTDOWN_SECONDS, AUTO_NEXT_TRIGGER_PROGRESS_THRESHOLD, AUTO_NEXT_TRIGGER_REMAINING_SECONDS } from "../constants"

interface UseAutoNextEpisodeParams {
    sourceId: string | undefined
    canAutoAdvance: boolean
    isPiPActive: boolean
    autoNextEnabled: boolean
    paused: boolean
    currentTime: number
    duration: number
    remainingTime: number
    eofReached: boolean
    playNextEpisode: () => void
    /**
     * Garceslab Anime (TV): the Netflix-style "Up next" card, which comes up
     * while the episode still plays (see src/features/player/domain/up-next.ts). `outroStart`
     * is where the ending (or else the next-episode preview) starts, when
     * known; without it the card comes up in the last 90 seconds.
     * `openingEnd`: no card before the opening ends.
     */
    upNext?: { outroStart: number | null; openingEnd?: number | null }
}

/**
 * Manages auto-next episode countdown logic.
 */
export function useAutoNextEpisode(params: UseAutoNextEpisodeParams) {
    const {
        sourceId, canAutoAdvance, isPiPActive, autoNextEnabled,
        paused, currentTime, duration, remainingTime, eofReached, playNextEpisode, upNext,
    } = params
    const early = !!upNext
    const outroStart = upNext?.outroStart ?? null
    const openingEnd = upNext?.openingEnd ?? null

    const autoNextTriggeredRef = React.useRef<string | null>(null)
    /** `${sourceId}:early` after "Watch credits" (the card returns at the end), `${sourceId}:end` for good. */
    const autoNextDismissedRef = React.useRef<string | null>(null)

    // #94: the timer ticks on its own; re-renders (several a second while the video plays) only
    // swap the function it calls at 0, so a new playNextEpisode each render can't reset it.
    const [timer] = React.useState(createUpNextCountdown)
    const [countdown, setCountdown] = React.useState<CountdownState | null>(null)
    const sourceIdRef = React.useRef(sourceId)
    const playNextEpisodeRef = React.useRef(playNextEpisode)
    React.useEffect(() => {
        sourceIdRef.current = sourceId
        playNextEpisodeRef.current = playNextEpisode
    })
    React.useEffect(() => {
        timer.setOnChange(setCountdown)
        timer.setOnDone(() => {
            const current = sourceIdRef.current
            if (!current || autoNextTriggeredRef.current === current) return
            autoNextTriggeredRef.current = current
            playNextEpisodeRef.current()
        })
        return () => {
            timer.setOnChange(() => {})
            timer.stop()
        }
    }, [timer])

    const cancelAutoNext = () => {
        if (sourceId) autoNextDismissedRef.current = `${sourceId}:${early && !eofReached ? "early" : "end"}`
        timer.stop()
    }

    // reset on source change
    React.useEffect(() => {
        timer.stop()
        autoNextTriggeredRef.current = null
        autoNextDismissedRef.current = null
    }, [sourceId, timer])

    // start countdown
    React.useEffect(() => {
        // mpv runs with keep-open, so it reports paused once the file ends; don't treat that as a user pause.
        if (!sourceId || !upNextAllowed({
            autoNextEnabled,
            canAutoAdvance,
            paused,
            eofReached,
            isPiPActive,
            triggered: autoNextTriggeredRef.current === sourceId,
            dismissedForGood: autoNextDismissedRef.current === `${sourceId}:end`,
        })) {
            // Both already cleared the countdown when the next episode played or the card was cancelled.
            timer.stop()
            return
        }

        let seconds: number | null = null
        if (early) {
            const stage = upNextStage({
                currentTime,
                duration,
                eofReached,
                outroStart,
                openingEnd,
                dismissedEarly: autoNextDismissedRef.current === `${sourceId}:early`,
            })
            if (stage) seconds = upNextCountdownSeconds(stage)
        } else {
            const progressRatio = duration > 0 ? currentTime / duration : 0
            const isNearEnd = duration > 0
                && currentTime > 0
                && progressRatio >= AUTO_NEXT_TRIGGER_PROGRESS_THRESHOLD
                && remainingTime <= AUTO_NEXT_TRIGGER_REMAINING_SECONDS
            if (isNearEnd || (eofReached && progressRatio >= AUTO_NEXT_TRIGGER_PROGRESS_THRESHOLD)) seconds = AUTO_NEXT_COUNTDOWN_SECONDS
        }
        if (seconds === null) {
            timer.stop()
            return
        }

        // A countdown already running keeps going (also once the episode ends).
        timer.start(seconds)
    }, [canAutoAdvance, isPiPActive, autoNextEnabled, remainingTime, sourceId, duration, eofReached, paused, currentTime, early, outroStart, openingEnd, timer])

    const remaining = countdown?.remaining ?? null

    const triggerAutoNext = () => {
        if (sourceId) autoNextTriggeredRef.current = sourceId
        timer.stop()
        playNextEpisode()
    }

    return {
        autoNextCountdown: remaining,
        /** The countdown's full length, for the card's filling button. */
        autoNextTotal: countdown?.total ?? null,
        cancelAutoNext,
        triggerAutoNext,
        autoNextTriggeredRef,
    }
}
