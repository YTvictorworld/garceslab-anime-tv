import { useIsServerConnected } from "@/lib/offline"
import type { MobilePlaybackSource, PlayerState } from "@/lib/player/types"
import { logger } from "@/lib/utils/logger"
import React from "react"
import { listHasEpisode } from "../domain/completion-save-queue.ts"
import { autoCompletionDue, completionLogReason, type UserWatchedChoice } from "../domain/mark-watched.ts"
import { streamStartGate } from "@/shared/utils/start-gate"
import { usePlayerPorts } from "./ports-context.ts"

const log = logger("continuity-sync")

const CONTINUITY_UPDATE_INTERVAL_MS = 15_000 // every 15s

/**
 * Garceslab Anime: the "watched" save of the episode playing. "saved" only
 * after the server confirmed it (or the offline queue took it); "pending"
 * while completion-save.ts retries it; "failed" when it was given up.
 */
export type EpisodeCompletionState = "idle" | "pending" | "saved" | "failed"

export function useContinuitySync(
    source: MobilePlaybackSource | null,
    playerState: PlayerState,
    /** Garceslab Anime: the ED start (AniSkip or chapters); the episode is watched from there (mark-watched.ts). */
    endingStart?: number | null,
) {
    const isConnected = useIsServerConnected()
    const {
        clientId,
        flushCompletionSaves,
        getCompletionSaveQueue,
        saveEpisodeCompletion,
        subscribeAppState,
        useEndViewerSession,
        useSaveEpisodeProgress,
        useSaveWatchHistory,
        useStartViewerSession,
    } = usePlayerPorts()
    const updateContinuity = useSaveWatchHistory()
    const updateAnimeProgress = useSaveEpisodeProgress(source?.mediaId, source?.episodeNumber ?? 0)
    const startManualTracking = useStartViewerSession()
    const cancelManualTracking = useEndViewerSession()

    // Requested once per episode; the queue retries it until the server confirms it.
    const hasRequestedCompletion = React.useRef(false)
    const completionKeyRef = React.useRef<string | null>(null)
    // Kept with its episode, so the next episode never shows the last one's state for a render.
    const [completion, setCompletion] = React.useState<{ sourceId: string | null; state: EpisodeCompletionState }>({ sourceId: null, state: "idle" })
    const completionState: EpisodeCompletionState = completion.sourceId === (source?.id ?? null) ? completion.state : "idle"
    // What the user chose with the player's eye: the automatic save respects it.
    const userChoiceRef = React.useRef<UserWatchedChoice>("none")
    const choiceEpisodeRef = React.useRef<string | null>(null)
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
    const setCompletionState = React.useCallback((state: EpisodeCompletionState) => {
        setCompletion({ sourceId: latestRef.current.source?.id ?? null, state })
    }, [])

    React.useEffect(() => {
        if (!isConnected || !source || source.serverStreamType || source.mediaId <= 0 || source.episodeNumber <= 0) return

        const { mediaId, episodeNumber } = source
        startManualTracking({
            mediaId,
            episodeNumber,
            clientId: clientId(),
        })

        return () => {
            // With the episode: a late cancel doesn't end the next episode's viewer session. The
            // next start waits for it (a retry of this episode would be cancelled with it).
            streamStartGate.hold(cancelManualTracking({ mediaId, episodeNumber }))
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
        const handleAppState = (nextState: string) => {
            if (nextState === "background" || nextState === "inactive") {
                flushContinuity()
                flushCompletionSaves("app background")
            }
        }

        return subscribeAppState(handleAppState)
    }, [flushContinuity])

    // Flush on unmount
    React.useEffect(() => {
        return () => {
            flushContinuity()
        }
    }, [flushContinuity])

    // Saves the episode as watched: at the credits or 85 % (first), or when the user marks it (mark-watched.ts).
    const requestCompletion = React.useCallback((reason: string, explicit = false) => {
        const activeSource = latestRef.current.source
        if (!activeSource || (!explicit && hasRequestedCompletion.current)) return
        hasRequestedCompletion.current = true
        log.info(`Episode completed (${reason}), syncing progress`)

        const variables = {
            mediaId: activeSource.mediaId,
            malId: activeSource.media?.idMal,
            episodeNumber: activeSource.episodeNumber,
            totalEpisodes: activeSource.media?.episodes || 0,
        }
        const known = activeSource.mediaId > 0 && activeSource.episodeNumber > 0
        if (!latestRef.current.isConnected && known && !explicit) {
            // Offline, the automatic save waits in the save queue (sent when the server is back):
            // it reads the list then, so a rewatch never moves the progress back.
            if (listHasEpisode(activeSource.entryListData?.progress, activeSource.episodeNumber)) {
                log.info(`Episode ${activeSource.episodeNumber} is already in the list progress, nothing to save`)
                setCompletionState("saved")
                return
            }
            const key = saveEpisodeCompletion({ ...variables, auto: true })
            if (key) {
                completionKeyRef.current = key
                setCompletionState("pending")
                return
            }
        }
        if (!latestRef.current.isConnected || !known) {
            // Offline: the offline mutation queue takes it, as before.
            latestRef.current.updateAnimeProgress(variables)
            setCompletionState("saved")
            return
        }
        // The automatic save is checked against the list before every send, so a rewatch of
        // an earlier episode never moves the list progress back; the user's own mark is not.
        const key = saveEpisodeCompletion({ ...variables, auto: !explicit })
        completionKeyRef.current = key
        if (key) setCompletionState(getCompletionSaveQueue().isPending(key) ? "pending" : "saved")
    }, [])

    // Detect completion: only while playing reaches the credits or 85 % (first);
    // leaving the player earlier never saves anything.
    React.useEffect(() => {
        if (!source) return
        const { currentTime, duration } = playerState
        if (!autoCompletionDue({
            currentTime,
            duration,
            endingStart,
            alreadyRequested: hasRequestedCompletion.current,
            choice: userChoiceRef.current,
        })) return
        requestCompletion(completionLogReason(currentTime, duration, endingStart))
    }, [endingStart, requestCompletion, source, playerState.currentTime, playerState.duration])

    /** "Mark as watched and continue": the same retried save, even after an unmark. */
    const markCompleted = React.useCallback(() => {
        userChoiceRef.current = "marked"
        requestCompletion("marked by the user", true)
    }, [requestCompletion])

    /** The player's eye: after a mark or an unmark, no automatic save for this episode. */
    const setUserWatchedChoice = React.useCallback((choice: UserWatchedChoice) => {
        userChoiceRef.current = choice
    }, [])

    /**
     * The player's eye unmarked the episode: drop its automatic save (queued,
     * retrying or done). Resolves once no request for it is still out.
     */
    const cancelCompletion = React.useCallback(async () => {
        const key = completionKeyRef.current
        completionKeyRef.current = null
        setCompletionState("idle")
        if (key) await getCompletionSaveQueue().cancel(key)
    }, [])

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
        // A direct-play retry of the same episode (fresh link, new source id) keeps the user's eye choice.
        const episodeKey = `${latestRef.current.source?.mediaId ?? ""}|${latestRef.current.source?.episodeNumber ?? ""}`
        if (episodeKey !== choiceEpisodeRef.current) userChoiceRef.current = "none"
        choiceEpisodeRef.current = episodeKey
        setCompletionState("idle")
        return () => {
            flushCompletionSaves("left the episode")
        }
    }, [source?.id])

    return {
        flushContinuity,
        completionState,
        markCompleted,
        setUserWatchedChoice,
        cancelCompletion,
    }
}
