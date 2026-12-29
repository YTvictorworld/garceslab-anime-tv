/**
 * Garceslab Anime: the server's automatic Spanish translation of a file's
 * subtitles, as a subtitle track of the TV's player (plan F5 / T-12,
 * docs/features/subtitle-translation.md). The server's types as the TV reads
 * them, and the rules: which states show the track, its label, the lines as
 * the player takes them, when the translation counts as "there" at a
 * position. Plain TypeScript, unit tested in tests/subtitle-translation.test.ts.
 */

/** The generated track's number (the server's domain.TrackNumber). */
export const TRANSLATED_TRACK_NUMBER = 90001

/** What the server says about the translation of a file (subtranslate.State). */
export type TranslationState =
    | "disabled" | "offline" | "has-spanish" | "no-source" | "none"
    | "queued" | "extracting" | "translating" | "ready" | "failed" | "cancelled" | "unknown"

/** The generated track (subtranslate.Track). */
export type TranslationTrackInfo = {
    number: number
    title: string
    lang: string
    /** The source's Matroska codec: S_TEXT/ASS or S_TEXT/UTF8. */
    codec: string
    /** The ASS header of the output (the file's styles); empty for SRT. */
    header?: string
    sourceLang?: string
}

/** A job's state for this TV (subtranslate.JobStatus); the stream link's payload carries one. */
export type TranslationStatus = {
    state: TranslationState
    jobId?: string
    kind?: string
    progress?: number
    etaSec?: number
    seq?: number
    track?: TranslationTrackInfo
    /** The profile has automatic translation on (its `autoTranslateSubtitles`). */
    autoTranslate?: boolean
    /** What untranslated parts show: "source" (the original, italic and dimmed) or "none". */
    gapFallback?: string
    error?: string
}

/** A line of the generated track (subtranslate.Line), times in seconds. */
export type TranslationLine = {
    trackNumber?: number
    readOrder: number
    start: number
    end: number
    text: string
    style?: string
    ass?: { layer?: string; name?: string; marginL?: string; marginR?: string; marginV?: string; effect?: string }
    /** The original line shown while its translation isn't ready (replaced by the same ReadOrder). */
    pending?: boolean
}

/** The answer of /jobs/:id/lines?since=seq (subtranslate.Lines). */
export type TranslationLines = {
    jobId: string
    seq: number
    lines?: TranslationLine[] | null
    /** Every line of the track is in this answer or an earlier one: its total is final. */
    complete?: boolean
}

/** The subtitle-translation-chunk event (subtranslate.Chunk). */
export type TranslationChunk = { jobId: string; seq: number }

/**
 * The server's announcement of a relayed or converted stream's translation (server #376), sent
 * only to the TV that started it, up to a couple of minutes after the start.
 */
export const TRANSLATION_ANNOUNCEMENT_EVENT = "native-player-subtitle-translation"
export type TranslationAnnouncement = { mediaId: number; episodeNumber: number; subtitleTranslation?: unknown }

/** An announcement kept from earlier counts only when it came after the last stream start went out. */
export function announcementIsFresh(receivedAt: number, lastStartSentAt: number): boolean {
    return receivedAt >= lastStartSentAt
}

/** An announcement for this episode's playback, read; anything else: null. */
export function announcementFor(payload: unknown, mediaId: number, episodeNumber: number): TranslationStatus | null {
    if (typeof payload !== "object" || payload === null) return null
    const announcement = payload as Partial<TranslationAnnouncement>
    if (announcement.mediaId !== mediaId || announcement.episodeNumber !== episodeNumber) return null
    return parseTranslationStatus(announcement.subtitleTranslation)
}

/** The websocket events of the translation, sent only to the devices watching the job. */
export const TRANSLATION_STATUS_EVENT = "subtitle-translation"
export const TRANSLATION_CHUNK_EVENT = "subtitle-translation-chunk"

/** A line as the TV's player takes it (the video player's streamed subtitle line). */
export type PlayerSubtitleLine = {
    trackNumber: number
    start: number
    end: number
    text: string
    style?: string
    ass?: TranslationLine["ass"]
    /** A later line with the same id replaces this one (the translation of a dimmed original). */
    id?: string
}

/** The track as the TV's player lists it (the video player's streamed subtitle track). */
export type PlayerSubtitleTrack = {
    number: number
    title?: string
    lang?: string
    codec?: string
    forced?: boolean
    header?: string
}

const RUNNING: readonly TranslationState[] = ["queued", "extracting", "translating"]
const WITH_TRACK: readonly TranslationState[] = [...RUNNING, "ready", "offline"]

/** The job is still being made. */
export function isTranslationRunning(state: TranslationState | undefined): boolean {
    return !!state && RUNNING.includes(state)
}

/**
 * Whether the player lists the translated track: a translation job of the
 * file (being made, done, or waiting for the language model). A file with
 * Spanish, nothing to translate from, the service off, or a failed or
 * cancelled job: no track.
 */
export function shouldShowTranslatedTrack(status: TranslationStatus | null | undefined): status is TranslationStatus & { jobId: string; track: TranslationTrackInfo } {
    if (!status || !status.jobId || !status.track) return false
    if (status.kind && status.kind !== "translate") return false
    return WITH_TRACK.includes(status.state)
}

/** The TV shows the label in Spanish: the track is in Spanish too. */
export const TRANSLATING_LABEL = "traduciendo..."
export const UNAVAILABLE_LABEL = "no disponible"

/**
 * The label in the subtitle list: "Español latino (traducción automática) · 42 %"
 * while it is made, the title once done. While the server is still reading
 * the file's subtitles, their total grows and a percentage could go down, so
 * until the total is final it says "· traduciendo..." without a number.
 */
export function translatedTrackLabel(title: string, state: TranslationState | undefined, progress: number | undefined, totalFinal: boolean): string {
    if (state === "offline") return `${title} · ${UNAVAILABLE_LABEL}`
    if (!isTranslationRunning(state)) return title
    if (!totalFinal) return `${title} · ${TRANSLATING_LABEL}`
    const pct = Math.max(0, Math.min(99, Math.round(progress ?? 0)))
    return `${title} · ${pct} %`
}

/** The player's id of a translated line: a later version of the same line replaces it. */
export function translatedLineId(readOrder: number): string {
    return `subtranslate:${readOrder}`
}

/** The server's lines as the player's streamed lines of the translated track. */
export function toPlayerLines(lines: readonly TranslationLine[]): PlayerSubtitleLine[] {
    return lines.map(line => ({
        trackNumber: TRANSLATED_TRACK_NUMBER,
        start: line.start,
        end: line.end,
        text: line.text,
        style: line.style,
        ass: line.ass,
        id: translatedLineId(line.readOrder),
    }))
}

/** The translated track as the player lists it (the server's title, language, codec and styles). */
export function toPlayerTrack(track: TranslationTrackInfo): PlayerSubtitleTrack {
    return {
        number: TRANSLATED_TRACK_NUMBER,
        title: track.title,
        lang: track.lang || "es-419",
        codec: track.codec || "S_TEXT/UTF8",
        header: track.header?.replace(/\u0000+$/, "") || undefined,
    }
}

/** How far before and after the position a translated line counts as "near" (the server's urgent window). */
export const NEAR_BEFORE_SEC = 2
export const NEAR_AFTER_SEC = 40

/**
 * Whether the track has a real translation (not the original shown while
 * waiting) around the position: the moment the player may switch to it.
 */
export function hasTranslatedLinesNear(lines: Iterable<TranslationLine>, positionSec: number): boolean {
    for (const line of lines) {
        if (line.pending) continue
        if (line.end >= positionSec - NEAR_BEFORE_SEC && line.start <= positionSec + NEAR_AFTER_SEC) return true
    }
    return false
}

/**
 * A failed request that will fail the same way again: a 4xx answer (the job
 * was deleted, the profile can't see it), except a timeout or a rate limit.
 */
export function isPermanentRequestError(error: unknown): boolean {
    const status = (error as { status?: unknown } | null)?.status
    return typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429
}

/** Reads the `subtitleTranslation` field of the stream link's payload (anything else: null). */
export function parseTranslationStatus(value: unknown): TranslationStatus | null {
    if (typeof value !== "object" || value === null) return null
    const status = value as Partial<TranslationStatus>
    if (typeof status.state !== "string") return null
    return status as TranslationStatus
}
