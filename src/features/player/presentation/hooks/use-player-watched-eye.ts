import { serverStatusAtom } from "@/atoms/server.atoms"
import { useIsServerConnected } from "@/lib/offline"
import { type CompletionMark, isEpisodeWatched, type PlayerEyeState, playerEyeLabels, playerEyeProgress, playerEyeRollback, playerEyeStart, playerEyeToggle, playerEyeVisible, type UserWatchedChoice } from "../../domain/mark-watched"
import type { MobilePlaybackSource } from "@/lib/player/types"
import { useAtomValue } from "jotai"
import * as React from "react"
import { usePlayerPorts } from "../../application/ports-context"

type Options = {
    source: MobilePlaybackSource | null | undefined
    completionState: CompletionMark
    /** useContinuitySync: the retried save, for "Mark as watched and continue". */
    markCompleted: () => void
    setUserWatchedChoice: (choice: UserWatchedChoice) => void
    cancelCompletion: () => Promise<void>
}

export type PlayerWatchedEye = {
    watched: boolean
    label: string
    spokenLabel: string
    onPress: () => void
}

/**
 * Garceslab Anime: the watched eye in the player's controls (docs/features/episode-progress.md).
 * It shows whether the profile's list counts the episode playing as watched
 * and toggles it with the same save as the anime page's eye (progress N or
 * N - 1, toast for a range, the server's error and a rollback on failure).
 * A mark or an unmark here is the user's choice for this playback: the
 * automatic save (credits or 85 %) doesn't run after it. No polling: it starts
 * from the list data the player already has and follows its own saves.
 */
export function usePlayerWatchedEye({ source, completionState, markCompleted, setUserWatchedChoice, cancelCompletion }: Options) {
    const connected = useIsServerConnected()
    const serverStatus = useAtomValue(serverStatusAtom)
    const { saveEpisodeProgress } = usePlayerPorts()
    const [eye, setEye] = React.useState<PlayerEyeState | null>(null)
    const completionRef = React.useRef(completionState)
    const busyRef = React.useRef(false)

    // A new episode: its own eye, set during render so it never shows the last one's state.
    let current = eye
    if (source && source.mediaId > 0 && (!eye || eye.sourceId !== source.id)) {
        current = playerEyeStart(eye ? { state: eye, completion: completionRef.current } : null, {
            id: source.id,
            mediaId: source.mediaId,
            episodeNumber: source.episodeNumber,
            listProgress: source.entryListData?.progress,
        })
        setEye(current)
    }
    completionRef.current = completionState

    const visible = playerEyeVisible({
        mediaId: source?.mediaId,
        episodeNumber: source?.episodeNumber,
        episodeType: source?.episode?.type,
        connected,
        hasListData: !!source?.entryListData,
        profilesEnforced: !!serverStatus?.profiles?.enforced,
        hasProfile: !!serverStatus?.currentProfile,
    })
    const progress = current ? playerEyeProgress(current, completionState) : null

    const latest = React.useRef({ current, source })
    latest.current = { current, source }

    const toggle = React.useCallback(async () => {
        const before = latest.current.current
        const activeSource = latest.current.source
        if (busyRef.current || !before || !activeSource || activeSource.id !== before.sourceId) return
        const completionBefore = completionRef.current
        const press = playerEyeToggle(before, completionBefore)
        busyRef.current = true
        setEye(press.next)
        setUserWatchedChoice(press.next.choice)
        try {
            // An unmark waits for a "watched" request still out, so N - 1 reaches the server after it.
            if (press.cancelCompletion) await cancelCompletion()
            const ok = await saveEpisodeProgress(before.mediaId, activeSource.media?.episodes, press.toggle.nextProgress, press.toggle.toast)
            if (ok) return
            const rollback = playerEyeRollback(before, completionBefore, press.cancelCompletion)
            setEye(shown => shown && shown.sourceId === before.sourceId ? rollback.state : shown)
            if (latest.current.source?.id !== before.sourceId) return
            setUserWatchedChoice(before.choice)
            if (rollback.requeueCompletion) markCompleted()
        }
        finally {
            busyRef.current = false
        }
    }, [cancelCompletion, markCompleted, setUserWatchedChoice])

    /** "Mark as watched and continue": the retried save, and the eye follows it. */
    const markWatched = React.useCallback(() => {
        setEye(shown => shown ? { ...shown, choice: "marked" } : shown)
        markCompleted()
    }, [markCompleted])

    const watched = current && progress !== null ? isEpisodeWatched(progress, current.episodeNumber) : false
    const labels = playerEyeLabels(current?.episodeNumber ?? 0, watched)
    const control = React.useMemo<PlayerWatchedEye | undefined>(() => visible && current ? {
        watched,
        label: labels.label,
        spokenLabel: labels.spokenLabel,
        onPress: () => void toggle(),
    } : undefined, [current, labels.label, labels.spokenLabel, toggle, visible, watched])

    return {
        /** For TVPlayerControls; undefined where the eye is hidden. */
        control,
        /** The list progress the player's prompts compare against. */
        listProgress: progress,
        markWatched,
    }
}
