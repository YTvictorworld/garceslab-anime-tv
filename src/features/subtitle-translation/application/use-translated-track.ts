import { logger } from "@/lib/utils/logger"
import * as React from "react"
import { TranslatedTrackSlot } from "../domain/translated-track-slot.ts"
import {
    TRANSLATION_ANNOUNCEMENT_EVENT,
    TRANSLATION_CHUNK_EVENT,
    TRANSLATION_STATUS_EVENT,
    type TranslationChunk,
    type TranslationStatus,
} from "../domain/translation-track.ts"
import { useSubtitleTranslationPorts } from "./ports-context.ts"

const log = logger("subtitle-translation")

/**
 * The translated track of one playback (`key`: the playback's id). Made during
 * render, so the player's first plan already lists the track when the stream
 * link brought its job; otherwise the track is added while playing once the
 * server starts a job for this episode (after OCR of image subtitles, or when
 * its answer came too late for the link). It asks the server only while
 * mounted, and follows the job's websocket events. Null without a playback.
 */
export function useTranslatedTrack(
    status: TranslationStatus | null | undefined,
    playback: { key: string; mediaId: number; episode: number } | null,
): TranslatedTrackSlot | null {
    const ports = useSubtitleTranslationPorts()
    const latest = React.useRef(status)
    latest.current = status
    // Read when the slot is made: a new server URL during an episode doesn't make a new slot.
    const portsRef = React.useRef(ports)
    portsRef.current = ports
    const key = playback?.key ?? null
    const mediaId = playback?.mediaId ?? 0
    const episode = playback?.episode ?? 0

    // One slot per playback: a new one would change the player's source and reload it.
    const slot = React.useMemo(() => {
        if (!key || mediaId <= 0) return null
        const current = portsRef.current
        return new TranslatedTrackSlot(latest.current, { mediaId, episode }, {
            fetchLines: (...args) => current.fetchLines(...args),
            fetchStatus: jobId => current.fetchStatus(jobId),
            fetchJobs: id => current.fetchJobs(id),
            sendPosition: (...args) => current.sendPosition(...args),
            setTimer: (fn, ms) => setTimeout(fn, ms),
            clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
            log: (message, detail) => log.warning(message, detail),
        })
    }, [episode, key, mediaId])

    React.useEffect(() => {
        if (!slot) return
        if (slot.session) log.info("Translated subtitle track", { jobId: slot.session.jobId, autoTranslate: slot.autoTranslate })
        slot.start()
        // A relayed or converted stream: the server announces its translation separately (maybe already).
        slot.onAnnouncement(ports.lastAnnouncement())
        const unsubscribe = ports.subscribeEvents((type, payload) => {
            if (type === TRANSLATION_STATUS_EVENT) slot.onStatus(payload as TranslationStatus)
            else if (type === TRANSLATION_CHUNK_EVENT) slot.onChunk(payload as TranslationChunk)
            else if (type === TRANSLATION_ANNOUNCEMENT_EVENT) slot.onAnnouncement(payload)
        })
        return () => {
            unsubscribe()
            slot.stop()
        }
    }, [ports, slot])

    // A new playback: the old one asks nothing more.
    React.useEffect(() => () => slot?.dispose(), [slot])

    return slot
}

/** The track's label ("… · 42 %"), kept up to date while shown. */
export function useTranslatedTrackLabel(session: TranslatedTrackSlot | null | undefined): string | null {
    const [, bump] = React.useReducer((n: number) => n + 1, 0)
    React.useEffect(() => session?.subscribeLabel(bump), [session])
    return session?.label ?? null
}
