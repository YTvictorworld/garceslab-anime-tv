/**
 * Garceslab Anime: one playback's translated subtitle track. It keeps the
 * track's lines by ReadOrder (a translation replaces the dimmed original it
 * stood for), asks the server for the lines newer than the last `seq` when
 * the job's websocket events say there are some (one request at a time,
 * coalesced), checks the job every 20 s while it runs in case an event was
 * missed, retries a failed request after 5 s doubling up to 60 s, stops
 * asking on a permanent 4xx answer (the lines so far stay), and tells the
 * server where the player is after a seek or a pause.
 *
 * No React, no player and no server here: the requests and the timers are
 * passed in, so it is tested with fakes (tests/subtitle-translation.test.ts).
 * The same rules as the web player's session (server PR #385).
 */
import {
    hasTranslatedLinesNear,
    isPermanentRequestError,
    isTranslationRunning,
    type PlayerSubtitleLine,
    type PlayerSubtitleTrack,
    shouldShowTranslatedTrack,
    toPlayerLines,
    toPlayerTrack,
    TRANSLATED_TRACK_NUMBER,
    translatedTrackLabel,
    type TranslationChunk,
    type TranslationLine,
    type TranslationLines,
    type TranslationStatus,
    type TranslationTrackInfo,
} from "./translation-track.ts"

export type TranslatedTrackDeps = {
    fetchLines: (jobId: string, since: number, gap: "source" | "none") => Promise<TranslationLines | undefined>
    fetchStatus: (jobId: string) => Promise<TranslationStatus | undefined>
    sendPosition: (jobId: string, positionSec: number, paused: boolean) => Promise<unknown>
    setTimer: (fn: () => void, ms: number) => unknown
    clearTimer: (handle: unknown) => void
    log?: (message: string, detail?: unknown) => void
}

/** A slow status check while the job runs, in case a websocket event was missed. */
export const STATUS_REFRESH_MS = 20_000
/** The first wait after a failed request for lines (doubles up to RETRY_MAX_MS). */
export const RETRY_MIN_MS = 5_000
export const RETRY_MAX_MS = 60_000

type LineListener = (lines: PlayerSubtitleLine[]) => void

export class TranslatedTrackSession {
    readonly jobId: string
    /** The track as the player lists it (its title never changes; the label below does). */
    readonly track: PlayerSubtitleTrack
    /** The profile has automatic translation on: the player may switch to the track by itself. */
    readonly autoTranslate: boolean

    private status: TranslationStatus
    private readonly info: TranslationTrackInfo
    private readonly lines = new Map<number, TranslationLine>()
    private readonly lineListeners = new Set<LineListener>()
    private readonly labelListeners = new Set<() => void>()
    private seq = 0
    private totalFinal: boolean

    private fetching = false
    private fetchAgain = false
    private retryMs = RETRY_MIN_MS
    private retryTimer: unknown = null
    private refreshTimer: unknown = null
    private running = false
    private disposed = false
    /** The job can't be read any more (a permanent error): no more requests. */
    private stopped = false

    private readonly deps: TranslatedTrackDeps

    constructor(status: TranslationStatus & { jobId: string; track: TranslationTrackInfo }, deps: TranslatedTrackDeps) {
        this.deps = deps
        this.jobId = status.jobId
        this.status = status
        this.info = status.track
        this.track = toPlayerTrack(status.track)
        this.autoTranslate = status.autoTranslate === true
        this.totalFinal = status.state === "ready"
    }

    /** A session for this state, or null when the file has no translation job to show. */
    static from(status: TranslationStatus | null | undefined, deps: TranslatedTrackDeps): TranslatedTrackSession | null {
        if (!shouldShowTranslatedTrack(status)) return null
        return new TranslatedTrackSession(status, deps)
    }

    /** "Español latino (traducción automática) · 42 %", "· traduciendo...", or the title once done. */
    get label(): string {
        return translatedTrackLabel(this.info.title, this.status.state, this.status.progress, this.totalFinal)
    }

    get lineCount(): number {
        return this.lines.size
    }

    /** Starts asking for lines (all of them first) and checking the job. Again after stop(): resumes. */
    start() {
        if (this.disposed || this.running) return
        this.running = true
        this.requestLines()
        this.scheduleRefresh()
    }

    /** Stops the requests and timers (the player went away); the lines so far stay. */
    stop() {
        this.running = false
        this.clearTimers()
    }

    dispose() {
        this.stop()
        this.disposed = true
        this.lineListeners.clear()
        this.labelListeners.clear()
    }

    /** The player's streamed-subtitles subscription: the lines known so far first, then each change. */
    subscribe(listener: LineListener): () => void {
        this.lineListeners.add(listener)
        if (this.lines.size > 0) listener(toPlayerLines([...this.lines.values()]))
        return () => {
            this.lineListeners.delete(listener)
        }
    }

    /** Calls `listener` when the label changes (the % or the state). */
    subscribeLabel(listener: () => void): () => void {
        this.labelListeners.add(listener)
        return () => {
            this.labelListeners.delete(listener)
        }
    }

    /** A subtitle-translation websocket event (another job's is ignored). */
    onStatus(next: TranslationStatus | null | undefined) {
        if (this.disposed || !next || next.jobId !== this.jobId) return
        const before = this.label
        const wasRunning = isTranslationRunning(this.status.state)
        // The event leaves the track out and keeps the profile's choice as it was.
        this.status = { ...this.status, ...next, track: this.status.track, autoTranslate: this.status.autoTranslate }
        if (next.state === "ready") this.totalFinal = true
        if (this.label !== before) this.notifyLabel()
        const finished = wasRunning && !isTranslationRunning(next.state)
        if ((next.seq ?? 0) > this.seq || finished) this.requestLines()
        this.scheduleRefresh()
    }

    /** A subtitle-translation-chunk websocket event: newer lines exist. */
    onChunk(chunk: TranslationChunk | null | undefined) {
        if (this.disposed || !chunk || chunk.jobId !== this.jobId) return
        if ((chunk.seq ?? 0) > this.seq) this.requestLines()
    }

    /** A seek, a pause or a resume: the server translates around the new position first. */
    onPosition(positionSec: number, paused: boolean) {
        if (this.disposed || this.stopped || !this.running || !isTranslationRunning(this.status.state)) return
        this.deps.sendPosition(this.jobId, positionSec, paused).catch(error => this.deps.log?.("Could not send the position", error))
    }

    /** A real translation (not the original shown while waiting) near the position. */
    hasTranslatedLinesNear(positionSec: number): boolean {
        return hasTranslatedLinesNear(this.lines.values(), positionSec)
    }

    /** Asks for the lines newer than the last seq; one request at a time, another after it if asked meanwhile. */
    requestLines() {
        if (this.disposed || this.stopped || !this.running) return
        if (this.fetching) {
            this.fetchAgain = true
            return
        }
        if (this.retryTimer !== null) {
            this.deps.clearTimer(this.retryTimer)
            this.retryTimer = null
        }
        this.fetching = true
        this.fetchAgain = false
        const gap = this.status.gapFallback === "none" ? "none" : "source"
        this.deps.fetchLines(this.jobId, this.seq, gap)
            .then((answer) => {
                if (this.disposed) return
                this.retryMs = RETRY_MIN_MS
                if (answer) this.applyLines(answer)
            })
            .catch((error: unknown) => {
                if (this.disposed) return
                this.deps.log?.("Could not load the translated lines", error)
                if (isPermanentRequestError(error)) {
                    this.stopped = true
                    this.clearTimers()
                    return
                }
                if (!this.running) return
                this.retryTimer = this.deps.setTimer(() => {
                    this.retryTimer = null
                    this.requestLines()
                }, this.retryMs)
                this.retryMs = Math.min(RETRY_MAX_MS, this.retryMs * 2)
            })
            .finally(() => {
                this.fetching = false
                if (this.fetchAgain && this.retryTimer === null) this.requestLines()
            })
    }

    private applyLines(answer: TranslationLines) {
        const changed: TranslationLine[] = []
        for (const line of answer.lines ?? []) {
            if (line.trackNumber && line.trackNumber !== TRANSLATED_TRACK_NUMBER) continue
            this.lines.set(line.readOrder, line)
            changed.push(line)
        }
        if (answer.seq > this.seq) this.seq = answer.seq
        if (answer.complete && !this.totalFinal) {
            const before = this.label
            this.totalFinal = true
            if (this.label !== before) this.notifyLabel()
        }
        if (changed.length === 0) return
        const playerLines = toPlayerLines(changed)
        for (const listener of Array.from(this.lineListeners)) listener(playerLines)
    }

    private scheduleRefresh() {
        if (this.refreshTimer !== null) {
            this.deps.clearTimer(this.refreshTimer)
            this.refreshTimer = null
        }
        if (this.disposed || this.stopped || !this.running || !isTranslationRunning(this.status.state)) return
        this.refreshTimer = this.deps.setTimer(() => {
            this.refreshTimer = null
            this.deps.fetchStatus(this.jobId)
                .then((next) => {
                    // No answer (or another job's): check again later rather than never.
                    if (next?.jobId === this.jobId) this.onStatus(next)
                    else this.scheduleRefresh()
                })
                .catch((error: unknown) => {
                    this.deps.log?.("Could not check the translation", error)
                    if (isPermanentRequestError(error)) {
                        this.stopped = true
                        this.clearTimers()
                    } else {
                        this.scheduleRefresh()
                    }
                })
        }, STATUS_REFRESH_MS)
    }

    private clearTimers() {
        if (this.retryTimer !== null) this.deps.clearTimer(this.retryTimer)
        if (this.refreshTimer !== null) this.deps.clearTimer(this.refreshTimer)
        this.retryTimer = null
        this.refreshTimer = null
    }

    private notifyLabel() {
        for (const listener of Array.from(this.labelListeners)) listener()
    }
}

/** The player's streamed subtitles (the file's tracks) with the translated track added. */
export type StreamedSubtitlesLike = {
    tracks: PlayerSubtitleTrack[]
    subscribe: (listener: (lines: PlayerSubtitleLine[]) => void) => () => void
    subscribeTracks?: (listener: (tracks: PlayerSubtitleTrack[]) => void) => () => void
}

/** What the merge needs of the translated track: a session, or a slot whose track may come later. */
export type TranslatedTrackSource = {
    readonly tracks?: PlayerSubtitleTrack[]
    readonly track?: PlayerSubtitleTrack
    subscribe: (listener: (lines: PlayerSubtitleLine[]) => void) => () => void
    subscribeTracks?: (listener: (tracks: PlayerSubtitleTrack[]) => void) => () => void
}

function translatedTracks(source: TranslatedTrackSource): PlayerSubtitleTrack[] {
    return source.tracks ?? (source.track ? [source.track] : [])
}

/**
 * The file's streamed subtitles with the translated track after them; its
 * lines come through the same subscription, and a track known only later is
 * added while playing. Without file subtitles, the translated track alone.
 */
export function withTranslatedTrack<T extends StreamedSubtitlesLike>(base: T | undefined, translated: TranslatedTrackSource): StreamedSubtitlesLike {
    return {
        tracks: [...base?.tracks ?? [], ...translatedTracks(translated)],
        subscribe: (listener) => {
            const offBase = base?.subscribe(listener)
            const offTranslated = translated.subscribe(listener)
            return () => {
                offBase?.()
                offTranslated()
            }
        },
        subscribeTracks: (listener) => {
            const offBase = base?.subscribeTracks?.(tracks => listener([...tracks, ...translatedTracks(translated)]))
            const offTranslated = translated.subscribeTracks?.(tracks => listener([...base?.tracks ?? [], ...tracks]))
            return () => {
                offBase?.()
                offTranslated?.()
            }
        },
    }
}
