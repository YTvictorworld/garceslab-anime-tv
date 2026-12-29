/**
 * Garceslab Anime (#100, plan §5.4): text the server reads from a file's
 * image subtitles (PGS) by OCR, shown as text tracks on the TV
 * ("English (OCR, automatic)"). The server lists a playback's OCR tracks
 * (`GET /api/v1/playback/ocr`, without their text); a track is added to the
 * player once it is ready, after the file's own tracks, with its text asked
 * for once (`GET /api/v1/playback/ocr/{id}`). The list is asked for when the
 * playback starts, when the server says an OCR track of this file changed
 * (`playback-ocr`; events of other files are left alone once this file's is
 * known), and every minute while one is being read.
 * Plain TypeScript, unit tested in tests/server-conversion.test.ts.
 */

/** An OCR track as the server lists it (webapi.OCRTrack). */
export type OcrTrack = {
    id: string
    /** The image track it reads. */
    track: number
    language?: string
    name?: string
    /** working, ready or failed. */
    state: string
    /** Its SRT so far (asked with content=1). */
    content?: string
}

/** The websocket event of an OCR track's new state. */
export const OCR_EVENT = "playback-ocr"
/** While a track is being read, the list is asked for again this often (in case an event was missed). */
export const OCR_REFRESH_MS = 60_000
/** OCR tracks get numbers of their own, apart from the file's tracks (Matroska numbers them 1–64 here). */
export const OCR_TRACK_NUMBER_BASE = 80_000

/** The server's list, keeping only well-formed tracks. */
export function parseOcrTracks(value: unknown): OcrTrack[] {
    if (!Array.isArray(value)) return []
    return value.filter((item): item is OcrTrack => {
        if (typeof item !== "object" || item === null) return false
        const track = item as Partial<OcrTrack>
        return typeof track.id === "string" && typeof track.track === "number" && typeof track.state === "string"
    })
}

/** A text line of an OCR track, as the player's streamed lines take it. */
export type OcrLine = { trackNumber: number; start: number; end: number; text: string }

function srtTime(value: string): number | null {
    const match = /^(\d+):(\d{1,2}):(\d{1,2})[,.](\d{1,3})$/.exec(value.trim())
    if (!match) return null
    const [, h, m, s, ms] = match
    return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000
}

/** An SRT text as lines of track `trackNumber` (line breaks as ASS's \N, which the player reads). */
export function parseSrtLines(srt: string, trackNumber: number): OcrLine[] {
    const lines: OcrLine[] = []
    for (const block of srt.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
        const rows = block.split("\n").map(row => row.trim()).filter(Boolean)
        const timing = rows.findIndex(row => row.includes("-->"))
        if (timing < 0) continue
        const [from, to] = rows[timing].split("-->")
        const start = srtTime(from)
        const end = srtTime(to?.split(/\s+/).filter(Boolean)[0] ?? "")
        const text = rows.slice(timing + 1).join("\\N")
        if (start === null || end === null || !text) continue
        lines.push({ trackNumber, start, end, text })
    }
    return lines
}

/** An OCR track as the player lists it. */
export type OcrPlayerTrack = { number: number; title?: string; lang?: string; codec: string }

export function ocrPlayerTrack(track: OcrTrack): OcrPlayerTrack {
    return {
        number: OCR_TRACK_NUMBER_BASE + track.track,
        title: track.name || "OCR (automatic)",
        lang: track.language || undefined,
        codec: "S_TEXT/UTF8",
    }
}

/** The playback-ocr event: {fileKey, track, id, state}. */
export type OcrEvent = { fileKey?: unknown; id?: unknown }

export type OcrTrackSetDeps = {
    /** GET /api/v1/playback/ocr (for the playback session, or the direct play), without the text. */
    fetchTracks: () => Promise<unknown>
    /** GET /api/v1/playback/ocr/{id}: a ready track's SRT. */
    fetchTrackText: (id: string) => Promise<string>
    /** Whether the server has OCR tracks at all (asked before the first request; default: yes). */
    enabled?: () => Promise<boolean>
    setTimer: (fn: () => void, ms: number) => unknown
    clearTimer: (handle: unknown) => void
    log?: (message: string, detail?: unknown) => void
}

/**
 * One playback's OCR tracks: asks the server, adds each ready track once
 * (its lines with it), and tells the player about tracks added later.
 */
export class OcrTrackSet {
    private readonly deps: OcrTrackSetDeps
    private readonly added = new Map<number, { track: OcrPlayerTrack; lines: OcrLine[] }>()
    /** Ready tracks whose text was empty (until the server reads them again). */
    private readonly empty = new Set<string>()
    private readonly trackListeners = new Set<(tracks: OcrPlayerTrack[]) => void>()
    private readonly lineListeners = new Set<(lines: OcrLine[]) => void>()
    private timer: unknown = null
    private running = false
    private fetching = false
    private again = false
    private waiting = false
    private off = false
    /** This file's key, learnt from an event about one of its tracks; other files' events are ignored. */
    private fileKey: string | null = null
    /** The last event that may be this file's (its key is learnt when the list has its track). */
    private candidate: { fileKey: string; id: string } | null = null

    constructor(deps: OcrTrackSetDeps) {
        this.deps = deps
    }

    /** The tracks added so far. */
    get tracks(): OcrPlayerTrack[] {
        return Array.from(this.added.values(), entry => entry.track)
    }

    start() {
        if (this.running) return
        this.running = true
        const enabled = this.deps.enabled
        if (!enabled) {
            this.refresh()
            return
        }
        // An older server has no OCR routes: nothing is asked, events are left alone.
        this.waiting = true
        void enabled().then((yes) => {
            this.waiting = false
            this.off = !yes
            if (yes) this.refresh()
        }, () => {
            this.waiting = false
            this.off = true
        })
    }

    stop() {
        this.running = false
        if (this.timer !== null) this.deps.clearTimer(this.timer)
        this.timer = null
    }

    /** The server says an OCR track changed (on this file, or another one). */
    onEvent(event?: OcrEvent | null) {
        const fileKey = typeof event?.fileKey === "string" ? event.fileKey : null
        if (this.fileKey && fileKey && fileKey !== this.fileKey) return
        if (!this.fileKey && fileKey && typeof event?.id === "string") this.candidate = { fileKey, id: event.id }
        this.refresh()
    }

    subscribeTracks(listener: (tracks: OcrPlayerTrack[]) => void): () => void {
        this.trackListeners.add(listener)
        if (this.added.size > 0) listener(this.tracks)
        return () => {
            this.trackListeners.delete(listener)
        }
    }

    /** The added tracks' lines first, then each new track's. */
    subscribe(listener: (lines: OcrLine[]) => void): () => void {
        this.lineListeners.add(listener)
        const known = Array.from(this.added.values()).flatMap(entry => entry.lines)
        if (known.length > 0) listener(known)
        return () => {
            this.lineListeners.delete(listener)
        }
    }

    /** Asks for the list; one request at a time, one more after it if asked meanwhile. */
    refresh() {
        if (!this.running || this.waiting || this.off) return
        if (this.fetching) {
            this.again = true
            return
        }
        this.fetching = true
        this.again = false
        if (this.timer !== null) {
            this.deps.clearTimer(this.timer)
            this.timer = null
        }
        this.deps.fetchTracks()
            .then(value => this.apply(parseOcrTracks(value)))
            .catch((error: unknown) => {
                this.deps.log?.("Could not list the OCR subtitle tracks", error)
                // Asked again later rather than only on the next event.
                if (this.running && this.timer === null) {
                    this.timer = this.deps.setTimer(() => {
                        this.timer = null
                        this.refresh()
                    }, OCR_REFRESH_MS)
                }
            })
            .finally(() => {
                this.fetching = false
                if (this.again) this.refresh()
            })
    }

    private async apply(tracks: OcrTrack[]) {
        if (!this.running) return
        const candidate = this.candidate
        if (!this.fileKey && candidate && tracks.some(track => track.id === candidate.id)) this.fileKey = candidate.fileKey
        this.candidate = null
        const fresh: { track: OcrPlayerTrack; lines: OcrLine[] }[] = []
        for (const track of tracks) {
            // Read again (working, failed): its text is asked for again once it is ready again.
            if (track.state !== "ready") this.empty.delete(track.id)
            if (track.state !== "ready") continue
            const player = ocrPlayerTrack(track)
            if (this.added.has(player.number) || this.empty.has(track.id)) continue
            let text = track.content
            if (!text) {
                try {
                    text = await this.deps.fetchTrackText(track.id)
                } catch (error) {
                    this.deps.log?.("Could not read an OCR subtitle track", error)
                    continue
                }
                if (!this.running) return
            }
            const lines = parseSrtLines(text ?? "", player.number)
            // An empty "ready" track is never added (the server reads it again), nor read again.
            if (lines.length === 0) {
                this.empty.add(track.id)
                continue
            }
            const entry = { track: player, lines }
            this.added.set(player.number, entry)
            fresh.push(entry)
        }
        if (fresh.length > 0) {
            const all = this.tracks
            for (const listener of Array.from(this.trackListeners)) listener(all)
            const lines = fresh.flatMap(entry => entry.lines)
            for (const listener of Array.from(this.lineListeners)) listener(lines)
        }
        if (tracks.some(track => track.state === "working") && this.timer === null) {
            this.timer = this.deps.setTimer(() => {
                this.timer = null
                this.refresh()
            }, OCR_REFRESH_MS)
        }
    }
}

/** Streamed subtitles (the file's tracks) as the player takes them. */
export type StreamedTracksLike<Track, Line> = {
    tracks: Track[]
    subscribe: (listener: (lines: Line[]) => void) => () => void
    subscribeTracks?: (listener: (tracks: Track[]) => void) => () => void
}

/** The file's streamed subtitles with the OCR tracks after them, added as they become ready. */
export function withOcrTracks<Track extends { number: number }, Line>(
    base: StreamedTracksLike<Track, Line> | undefined,
    ocr: OcrTrackSet,
): StreamedTracksLike<Track | OcrPlayerTrack, Line | OcrLine> {
    const baseTracks: (Track | OcrPlayerTrack)[] = base?.tracks ?? []
    return {
        tracks: [...baseTracks, ...ocr.tracks],
        subscribe: (listener) => {
            const offBase = base?.subscribe(listener)
            const offOcr = ocr.subscribe(listener)
            return () => {
                offBase?.()
                offOcr()
            }
        },
        subscribeTracks: (listener) => {
            const offBase = base?.subscribeTracks?.(tracks => listener([...tracks, ...ocr.tracks]))
            const offOcr = ocr.subscribeTracks(tracks => listener([...base?.tracks ?? [], ...tracks]))
            return () => {
                offBase?.()
                offOcr()
            }
        },
    }
}
