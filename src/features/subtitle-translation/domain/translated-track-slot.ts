/**
 * Garceslab Anime: the place of the translated track in one playback, whether
 * or not a translation exists when the stream starts. The stream link may
 * bring the job (then the track is there from the start), or not: the file had
 * no text subtitles yet (a PGS-only release whose text the server reads by OCR
 * later), or the server's answer came too late for the link. The server then
 * starts the job afterwards and sends its websocket events to this TV; the
 * slot looks the job up (it must be this episode's), and the track is added
 * to the player while it plays.
 *
 * No React, no player and no server here (tests/subtitle-translation.test.ts).
 */
import { type TranslatedTrackDeps, TranslatedTrackSession } from "./translated-track-session.ts"
import {
    announcementFor,
    type PlayerSubtitleLine,
    type PlayerSubtitleTrack,
    shouldShowTranslatedTrack,
    type TranslationChunk,
    type TranslationStatus,
} from "./translation-track.ts"

/** A job of the list (subtranslate.Job), as far as the slot needs it. */
export type TranslationJobRow = { id: string; mediaId: number; episode: number; kind?: string }

export type TranslatedTrackSlotDeps = TranslatedTrackDeps & {
    /** GET /api/v1/subtranslate/jobs?mediaId= (the anime's jobs). */
    fetchJobs: (mediaId: number) => Promise<TranslationJobRow[] | undefined>
}

export class TranslatedTrackSlot {
    private readonly deps: TranslatedTrackSlotDeps
    private readonly mediaId: number
    private readonly episode: number
    private current: TranslatedTrackSession | null = null
    private readonly lineListeners = new Map<(lines: PlayerSubtitleLine[]) => void, (() => void) | null>()
    private readonly trackListeners = new Set<(tracks: PlayerSubtitleTrack[]) => void>()
    private readonly labelListeners = new Set<() => void>()
    private offLabel: (() => void) | null = null
    /** Job ids already looked up (found to be another episode's, or not a translation). */
    private readonly checked = new Set<string>()
    private looking = false
    private running = false
    private disposed = false

    constructor(initial: TranslationStatus | null | undefined, playback: { mediaId: number; episode: number }, deps: TranslatedTrackSlotDeps) {
        this.deps = deps
        this.mediaId = playback.mediaId
        this.episode = playback.episode
        const session = TranslatedTrackSession.from(initial, deps)
        if (session) this.adopt(session)
    }

    /** The translation's session, once there is one. */
    get session(): TranslatedTrackSession | null {
        return this.current
    }

    /** The track the player lists now (none until a job is known). */
    get tracks(): PlayerSubtitleTrack[] {
        return this.current ? [this.current.track] : []
    }

    get autoTranslate(): boolean {
        return this.current?.autoTranslate ?? false
    }

    get label(): string | null {
        return this.current?.label ?? null
    }

    hasTranslatedLinesNear(positionSec: number): boolean {
        return this.current?.hasTranslatedLinesNear(positionSec) ?? false
    }

    start() {
        if (this.disposed) return
        this.running = true
        this.current?.start()
    }

    stop() {
        this.running = false
        this.current?.stop()
    }

    dispose() {
        this.stop()
        this.disposed = true
        this.offLabel?.()
        this.current?.dispose()
        this.lineListeners.clear()
        this.trackListeners.clear()
        this.labelListeners.clear()
    }

    /** A subtitle-translation event: for the known job, or a job to look up. */
    onStatus(status: TranslationStatus | null | undefined) {
        if (this.disposed || !status?.jobId) return
        if (this.current) {
            this.current.onStatus(status)
            return
        }
        void this.lookUp(status.jobId)
    }

    /** The server's announcement of this playback's translation (a relayed or converted stream). */
    onAnnouncement(payload: unknown) {
        if (this.disposed) return
        const status = announcementFor(payload, this.mediaId, this.episode)
        // The same job again: nothing new. Another job (the stream was started again): it replaces it.
        if (!status || (this.current && status.jobId === this.current.jobId)) return
        const session = TranslatedTrackSession.from(status, this.deps)
        if (!session) return
        if (this.current) this.replace()
        this.adopt(session)
    }

    /** Drops the current session (another job takes its place). */
    private replace() {
        this.offLabel?.()
        this.offLabel = null
        for (const [listener, off] of Array.from(this.lineListeners.entries())) {
            off?.()
            this.lineListeners.set(listener, null)
        }
        this.current?.dispose()
        this.current = null
    }

    onChunk(chunk: TranslationChunk | null | undefined) {
        if (this.disposed || !chunk?.jobId) return
        if (this.current) this.current.onChunk(chunk)
        else void this.lookUp(chunk.jobId)
    }

    onPosition(positionSec: number, paused: boolean) {
        this.current?.onPosition(positionSec, paused)
    }

    /** The player's line subscription: follows the session, including one that appears later. */
    subscribe(listener: (lines: PlayerSubtitleLine[]) => void): () => void {
        this.lineListeners.set(listener, this.current ? this.current.subscribe(listener) : null)
        return () => {
            this.lineListeners.get(listener)?.()
            this.lineListeners.delete(listener)
        }
    }

    /** Tracks that appear while playing (the translated track, once its job is known). */
    subscribeTracks(listener: (tracks: PlayerSubtitleTrack[]) => void): () => void {
        this.trackListeners.add(listener)
        return () => {
            this.trackListeners.delete(listener)
        }
    }

    subscribeLabel(listener: () => void): () => void {
        this.labelListeners.add(listener)
        return () => {
            this.labelListeners.delete(listener)
        }
    }

    /** Looks a job up once: it must be a translation of this anime's episode. */
    private async lookUp(jobId: string) {
        if (this.looking || this.checked.has(jobId) || !this.running) return
        this.looking = true
        try {
            const jobs = await this.deps.fetchJobs(this.mediaId)
            if (this.disposed || this.current) return
            const row = jobs?.find(job => job.id === jobId)
            if (!row || row.mediaId !== this.mediaId || row.episode !== this.episode || (row.kind && row.kind !== "translate")) {
                this.checked.add(jobId)
                return
            }
            const status = await this.deps.fetchStatus(jobId)
            if (this.disposed || this.current) return
            const session = status && shouldShowTranslatedTrack(status) ? TranslatedTrackSession.from({ ...status, jobId }, this.deps) : null
            if (!session) {
                this.checked.add(jobId)
                return
            }
            this.adopt(session)
            this.deps.log?.("Translated track found after the start", { jobId })
        }
        catch (error) {
            // Asked again on the job's next event.
            this.deps.log?.("Could not look the translation up", error)
        }
        finally {
            this.looking = false
        }
    }

    private adopt(session: TranslatedTrackSession) {
        this.current = session
        this.offLabel = session.subscribeLabel(() => this.notifyLabel())
        for (const listener of Array.from(this.lineListeners.keys())) this.lineListeners.set(listener, session.subscribe(listener))
        if (this.running) session.start()
        const tracks = this.tracks
        for (const listener of Array.from(this.trackListeners)) listener(tracks)
        this.notifyLabel()
    }

    private notifyLabel() {
        for (const listener of Array.from(this.labelListeners)) listener()
    }
}
