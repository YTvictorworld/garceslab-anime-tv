import { logger } from "@/lib/utils/logger"
import * as React from "react"
import { TranslatedTrackSession } from "../domain/translated-track-session.ts"
import {
    TRANSLATION_CHUNK_EVENT,
    TRANSLATION_STATUS_EVENT,
    type TranslationChunk,
    type TranslationStatus,
} from "../domain/translation-track.ts"
import { useSubtitleTranslationPorts } from "./ports-context.ts"

const log = logger("subtitle-translation")

/**
 * The translated track of one playback (`key`: the playback's id), made from
 * the translation state the stream link brought, or null when the file has
 * no translation job. Made during render, so the player's first plan already
 * lists the track; it asks the server only while mounted, and follows the
 * job's websocket events.
 */
export function useTranslatedTrack(status: TranslationStatus | null | undefined, key: string | null | undefined): TranslatedTrackSession | null {
    const ports = useSubtitleTranslationPorts()
    const jobId = status?.jobId ?? null
    const latest = React.useRef(status)
    latest.current = status

    const session = React.useMemo(() => {
        if (!key || !jobId) return null
        return TranslatedTrackSession.from(latest.current, {
            fetchLines: ports.fetchLines,
            fetchStatus: ports.fetchStatus,
            sendPosition: ports.sendPosition,
            setTimer: (fn, ms) => setTimeout(fn, ms),
            clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
            log: (message, detail) => log.warning(message, detail),
        })
    }, [jobId, key, ports])

    React.useEffect(() => {
        if (!session) return
        log.info("Translated subtitle track", { jobId: session.jobId, autoTranslate: session.autoTranslate })
        session.start()
        const unsubscribe = ports.subscribeEvents((type, payload) => {
            if (type === TRANSLATION_STATUS_EVENT) session.onStatus(payload as TranslationStatus)
            else if (type === TRANSLATION_CHUNK_EVENT) session.onChunk(payload as TranslationChunk)
        })
        return () => {
            unsubscribe()
            session.stop()
        }
    }, [ports, session])

    // A new playback (or no job any more): the old one asks nothing more.
    React.useEffect(() => () => session?.dispose(), [session])

    return session
}

/** The track's label ("… · 42 %"), kept up to date while shown. */
export function useTranslatedTrackLabel(session: TranslatedTrackSession | null | undefined): string | null {
    const [, bump] = React.useReducer((n: number) => n + 1, 0)
    React.useEffect(() => session?.subscribeLabel(bump), [session])
    return session?.label ?? null
}
