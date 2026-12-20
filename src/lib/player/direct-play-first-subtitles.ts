/**
 * The first subtitle lines of a direct-play start (issue #58).
 *
 * Since #55 every subtitle read waited for the first frame, so a line in the
 * first second (a cold open, or dialogue at the resume point) was not in the
 * player when the picture appeared. Now the lines of the first
 * `FIRST_WINDOW_SEC` from the start position are read right after the
 * header, while the <video> loads, with the header's unpaced reader: only the
 * shown track's blocks (other tracks' blocks inside those reads come along),
 * in small reads that hold little video. The player holds play() until they
 * are in, at most `FIRST_SUBTITLES_CAP_MS` after the video could start on
 * its own; with subtitles off or no text track nothing waits. Everything
 * else stays as #55 made it: paced, after the first frame.
 * Kept free of React Native (and of `@/` imports) so the tests load it.
 */
import type { MkvIndex } from "@/features/direct-play"
import type { RangeReader } from "@/features/direct-play"
import type { SubtitleExtractor, WindowReadResult } from "@/features/direct-play"
import { chooseSubtitleTrack, type SubtitleSelectionPrefs } from "../../features/player/contracts/index.ts"

/** The longest play() waits for the first lines once the video could start: then it starts without them. */
export const FIRST_SUBTITLES_CAP_MS = 1500
/** Lines on screen in this many seconds from the start position are read before play(). */
export const FIRST_WINDOW_SEC = 20
/** At most this many reads for them (later lines come with the usual reads). */
export const FIRST_WINDOW_MAX_READS = 8
/** Blocks closer than this share a read: small, so a read holds little video. */
export const FIRST_WINDOW_MERGE_GAP_BYTES = 256 * 1024
/** Fonts (the whole Attachments element) up to this size are read along with the first lines; bigger sets come after the first frame. */
export const FIRST_FONTS_MAX_BYTES = 8 * 1024 * 1024

const ASS_CODECS = new Set(["S_TEXT/ASS", "S_TEXT/SSA"])

/** A streamed subtitle track as the web player lists it. */
export type StartTrack = { number: number; lang?: string; title?: string; forced?: boolean; codec?: string }

/**
 * The track the player will show at the start (the preferred language, or
 * the first full track), as the web player's auto-select picks it
 * (track-matching.ts); null with subtitles off or no track. In direct play
 * the streamed tracks are the player's only subtitles, listed as 1…n.
 */
export function subtitleTrackAtStart(tracks: StartTrack[], prefs: SubtitleSelectionPrefs): StartTrack | null {
    const id = chooseSubtitleTrack(tracks.map((track, i) => ({ id: i + 1, language: track.lang, title: track.title, forced: track.forced })), prefs)
    return id === null ? null : tracks[id - 1] ?? null
}

export type FirstSubtitlesPlan =
    | { wait: false; reason: string }
    | { wait: true; track: StartTrack; fonts: boolean }

/** Whether the start waits for the first lines (and the fonts), and for which track. */
export function planFirstSubtitles(input: {
    tracks: StartTrack[]
    prefs: SubtitleSelectionPrefs & { autoPlay: boolean }
    /** The extractor's strategy: only the Cues say where the first lines are. */
    strategy: string
    /** The Attachments element's size, or null when the file has none. */
    attachmentsBytes: number | null
}): FirstSubtitlesPlan {
    if (input.tracks.length === 0) return { wait: false, reason: "no text subtitle track" }
    if (!input.prefs.showSubtitles) return { wait: false, reason: "subtitles off" }
    if (!input.prefs.autoPlay) return { wait: false, reason: "autoplay off" }
    const track = subtitleTrackAtStart(input.tracks, input.prefs)
    if (!track) return { wait: false, reason: "no track to show" }
    if (input.strategy !== "cues") return { wait: false, reason: "the Cues don't index the subtitles" }
    const fonts = ASS_CODECS.has(track.codec ?? "") && input.attachmentsBytes !== null && input.attachmentsBytes <= FIRST_FONTS_MAX_BYTES
    return { wait: true, track, fonts }
}

/** The span read before play(): from the start position on. Lines that began before it and still show count too. */
export function firstWindow(startSec: number): { fromSec: number; toSec: number } {
    const from = Math.max(0, startSec)
    return { fromSec: from, toSec: from + FIRST_WINDOW_SEC }
}

/**
 * Where playback starts: the source's own position (a retry, a kept stream),
 * otherwise the watch history's resume point (the TV's rule), as the player
 * would seek to once playing. Direct-play streams from Continue watching carry
 * no position of their own, so without this the first lines were read at 0
 * while the episode resumed mid-file (issue #58, first TV test).
 */
export function directPlayStartSec(sourceResumeSec: number | undefined, historyResumeSec: number | null | undefined): number {
    const pick = sourceResumeSec !== undefined && sourceResumeSec > 0 ? sourceResumeSec : historyResumeSec
    return pick !== null && pick !== undefined && Number.isFinite(pick) && pick > 0 ? pick : 0
}

/** What the Cues say about the shown track around the start: its lines in the window, and the next one from the start. */
export function windowCues(index: Pick<MkvIndex, "cues" | "timestampScale">, track: number, startSec: number): { inWindow: number; nextLineSec: number | null } {
    const { fromSec, toSec } = firstWindow(startSec)
    const scale = index.timestampScale / 1e9
    let inWindow = 0
    let next: number | null = null
    for (const cue of index.cues) {
        if (cue.track !== track) continue
        const start = cue.time * scale
        const end = cue.duration !== undefined ? start + cue.duration * scale : start
        if (start <= toSec && end >= fromSec) inWindow++
        if (start >= fromSec && (next === null || start < next)) next = start
    }
    return { inWindow, nextLineSec: next }
}

/** The Attachments element's size in bytes, or null when the file has none. */
export function attachmentsBytes(index: Pick<MkvIndex, "attachmentsElement">): number | null {
    const element = index.attachmentsElement
    return element ? element.dataStart - element.start + element.size : null
}

export type FirstSubtitlesResult = WindowReadResult & {
    /** The fonts were read along (or there were none to wait for). */
    fonts: boolean
    error?: string
}

/**
 * Reads the first window's lines (handed to the player through the
 * extractor's onLines as they come) and, when asked, the fonts, in parallel.
 * Never rejects: a failure only means play() doesn't wait for it.
 */
export async function readFirstSubtitles(input: {
    extractor: SubtitleExtractor
    reader: RangeReader
    track: number
    startSec: number
    loadFonts?: () => Promise<boolean>
}): Promise<FirstSubtitlesResult> {
    const { fromSec, toSec } = firstWindow(input.startSec)
    const lines = input.extractor.readWindow(fromSec, toSec, {
        reader: input.reader,
        tracks: [input.track],
        mergeGapBytes: FIRST_WINDOW_MERGE_GAP_BYTES,
        maxReads: FIRST_WINDOW_MAX_READS,
    }).then(
        result => ({ ...result, error: undefined as string | undefined }),
        (error: unknown) => ({ lines: 0, requests: 0, missed: 0, error: error instanceof Error ? error.message : String(error) }),
    )
    const fonts = input.loadFonts ? input.loadFonts().catch(() => false) : Promise.resolve(true)
    const [read, fontsRead] = await Promise.all([lines, fonts])
    return { ...read, fonts: fontsRead }
}
