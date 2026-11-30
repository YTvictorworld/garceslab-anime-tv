import { getClientIdentity } from "@/api/client/client-identity"
import { useUpdateAnimeEntryProgress } from "@/api/hooks/anime_entries.hooks"
import { useUpdateContinuityWatchHistoryItem } from "@/api/hooks/continuity.hooks"
import { usePlaybackCancelManualTracking, usePlaybackStartManualTracking } from "@/api/hooks/playback_manager.hooks"
import { useIsServerConnected } from "@/lib/offline"
import { logger } from "@/lib/utils/logger"
import React from "react"
import { AppState, type AppStateStatus } from "react-native"
import { flushCompletionSaves, getCompletionSaveQueue, saveEpisodeCompletion } from "./completion-save"
import type { MobilePlaybackSource, PlayerState } from "./types"

const log = logger("continuity-sync")

const CONTINUITY_UPDATE_INTERVAL_MS = 15_000 // every 15s
const COMPLETION_THRESHOLD = 0.85 // 85% watched = completed

/**
 * Garceslab Anime: the "watched" save of the episode playing. "saved" only
 * after the server confirmed it (or the offline queue took it); "pending"
 * while completion-save.ts retries it; "failed" when it was given up.
 */
export type EpisodeCompletionState = "idle" | "pending" | "saved" | "failed"

export function useContinuitySync(
    source: MobilePlaybackSource | null,
    playerState: PlayerState,
) {
    const isConnected = useIsServerConnected()
    const { mutate: updateContinuity } = useUpdateContinuityWatchHistoryItem()
    const { mutate: updateAnimeProgress } = useUpdateAnimeEntryProgress(source?.mediaId, source?.episodeNumber ?? 0, false)
    const { mutate: startManualTracking } = usePlaybackStartManualTracking()
    const { mutate: cancelManualTracking } = usePlaybackCancelManualTracking({})

    // Requested once per episode; the queue retries it until the server confirms it.
    const hasRequestedCompletion = React.useRef(false)
    const completionKeyRef = React.useRef<string | null>(null)
    const [completionState, setCompletionState] = React.useState<EpisodeCompletionState>("idle")
    const latestRef = React.useRef({
        isConnected,
        source,
        currentTime: playerState.currentTime,
        duration: playerState.duration,
        updateContinuity,
        updateAnimeProgress,
    })
    latestRef.current = {
        isConnected,
        source,
        currentTime: playerState.currentTime,
        duration: playerState.duration,
        updateContinuity,
        updateAnimeProgress,
    }

    React.useEffect(() => {
        if (!isConnected || !source || source.serverStreamType || source.mediaId <= 0 || source.episodeNumber <= 0) return

        const { mediaId, episodeNumber } = source
        startManualTracking({
            mediaId,
            episodeNumber,
            clientId: getClientIdentity().clientId,
        })

        return () => {
            // With the episode: a late cancel doesn't end the next episode's viewer session.
            cancelManualTracking({ mediaId, episodeNumber })
        }
    }, [cancelManualTracking, isConnected, source?.episodeNumber, source?.id, source?.mediaId, source?.serverStreamType, startManualTracking])

    const flushContinuity = React.useCallback(() => {
        const latest = latestRef.current
        if (!latest.isConnected || !latest.source || latest.duration <= 0) return

        const activeSource = latest.source
        latest.updateContinuity({
            options: {
                currentTime: latest.currentTime,
                duration: latest.duration,
                mediaId: activeSource.mediaId,
                episodeNumber: activeSource.episodeNumber,
                filepath: activeSource.localFile?.path,
                kind: activeSource.continuityKind,
            },
        })
    }, [])

    // Periodic continuity updates while playing
    React.useEffect(() => {
        if (!source || playerState.paused || playerState.duration <= 0) return

        const interval = setInterval(() => {
            flushContinuity()
        }, CONTINUITY_UPDATE_INTERVAL_MS)

        return () => clearInterval(interval)
    }, [source?.id, playerState.paused, playerState.duration, flushContinuity])

    // Flush on pause
    React.useEffect(() => {
        if (playerState.paused && source && playerState.duration > 0) {
            flushContinuity()
        }
    }, [playerState.paused, source, playerState.duration, flushContinuity])

    // Flush on app background
    React.useEffect(() => {
        const handleAppState = (nextState: AppStateStatus) => {
            if (nextState === "background" || nextState === "inactive") {
                flushContinuity()
                flushCompletionSaves("app background")
            }
        }

        const sub = AppState.addEventListener("change", handleAppState)
        return () => sub.remove()
    }, [flushContinuity])

    // Flush on unmount
    React.useEffect(() => {
        return () => {
            flushContinuity()
        }
    }, [flushContinuity])

    // Saves the episode as watched: at 85 %, or when the user marks it (mark-watched.ts).
    const requestCompletion = React.useCallback((reason: string) => {
        const activeSource = latestRef.current.source
        if (!activeSource || hasRequestedCompletion.current) return
        hasRequestedCompletion.current = true
        log.info(`Episode completed (${reason}), syncing progress`)

        const variables = {
            mediaId: activeSource.mediaId,
            malId: activeSource.media?.idMal,
            episodeNumber: activeSource.episodeNumber,
            totalEpisodes: activeSource.media?.episodes || 0,
        }
        if (!latestRef.current.isConnected || activeSource.mediaId <= 0 || activeSource.episodeNumber <= 0) {
            // Offline: the offline mutation queue takes it, as before.
            latestRef.current.updateAnimeProgress(variables)
            setCompletionState("saved")
            return
        }
        const key = saveEpisodeCompletion(variables)
        completionKeyRef.current = key
        if (key) setCompletionState(getCompletionSaveQueue().isPending(key) ? "pending" : "saved")
    }, [])

    // Detect completion
    React.useEffect(() => {
        if (!source || playerState.duration <= 0 || hasRequestedCompletion.current) return

        const ratio = playerState.currentTime / playerState.duration

        if (ratio >= COMPLETION_THRESHOLD) {
            requestCompletion(`${Math.round(ratio * 100)}%`)
        }
    }, [requestCompletion, source, playerState.currentTime, playerState.duration])

    /** "Mark as watched" from a prompt: the same save as at 85 %. */
    const markCompleted = React.useCallback(() => requestCompletion("marked by the user"), [requestCompletion])

    // "saved" only once the server confirmed it.
    React.useEffect(() => getCompletionSaveQueue().subscribe((save, outcome) => {
        if (save.key !== completionKeyRef.current) return
        setCompletionState(outcome === "dropped" ? "failed" : "saved")
    }), [])

    // New episode: a new completion. Leaving the episode (next episode, Back,
    // Stop, unmount) sends a save still waiting for its retry right away.
    React.useEffect(() => {
        hasRequestedCompletion.current = false
        completionKeyRef.current = null
        setCompletionState("idle")
        return () => {
            flushCompletionSaves("left the episode")
        }
    }, [source?.id])

    return {
        flushContinuity,
        completionState,
        markCompleted,
    }
}
