/**
 * When each step of a direct-play start happened, from the moment the
 * server's link reached the TV to the first frame, plus the subtitle and
 * font reads that follow it (issue #53). Shown in Playback stats (Info key)
 * and logged once per start. Never holds the link.
 * Kept free of React Native (and of `@/` imports) so the tests load it.
 */

/** The steps, in the order they normally happen, with their names on screen. */
export const STARTUP_STEPS = [
    ["player", "player"],
    ["ebml", "EBML"],
    ["seekhead", "SeekHead"],
    ["tracks", "Tracks"],
    ["cues", "Cues"],
    ["header", "header done"],
    ["plan", "source to <video>"],
    ["loadstart", "loadstart"],
    ["loadedmetadata", "loadedmetadata"],
    ["canplay", "canplay"],
    ["playing", "first frame"],
    ["timeupdate", "t>0"],
    ["subtitleReads", "subtitle reads"],
    ["firstLines", "first subtitle lines"],
    ["fontsRead", "fonts read"],
    ["fontsLoaded", "fonts to libass"],
] as const

export type StartupMark = typeof STARTUP_STEPS[number][0]

/** Steps that wait for the first frame on purpose: the subtitle and font reads. */
const AFTER_FIRST_FRAME = new Set<StartupMark>(["subtitleReads", "firstLines", "fontsRead", "fontsLoaded"])

export type StartupTiming = {
    /** When the server's link reached the app (epoch ms), or null when unknown (then `sessionAt` is the origin). */
    linkAt: number | null
    /** When the player started the direct-play session (epoch ms). */
    sessionAt: number
    /** Epoch ms of each step, the first time it happened. */
    marks: Partial<Record<StartupMark, number>>
    /** CDN requests the TV's own reader sent before the first frame (the <video>'s are not counted). */
    requestsBeforeFirstFrame: number | null
    /** Header reads and their bytes. */
    headerRequests: number
    headerBytes: number
    /** The first subtitle lines, read before play() (issue #58); null until the header is read. */
    firstSubtitles: FirstSubtitlesTiming | null
}

export type FirstSubtitlesTiming = {
    /** The longest play() waits for them once the video could start. */
    capMs: number
    /** Why play() doesn't wait (subtitles off, no text track...); unset when it does. */
    skipped?: string
    /** The track read, and whether its fonts are read along (fontsReady: and were). */
    track?: number
    trackLang?: string
    /** The window read: from this position (s), this long. */
    fromSec?: number
    windowSec?: number
    /** Lines of the track the Cues list in the window, and the first line from the start (s). */
    cuesInWindow?: number
    nextLineSec?: number | null
    fonts?: boolean
    fontsReady?: boolean
    /** Epoch ms when the lines (and fonts) were in the player. */
    readyAt?: number
    lines?: number
    requests?: number
    /** Lines of the window left for the usual reads. */
    missed?: number
    error?: string
    /** When play() went: on "ready", at the "cap", or the viewer first ("cancelled"). */
    release?: { reason: "ready" | "cap" | "cancelled"; waitedMs: number; at: number }
}

export function createStartupTiming(sessionAt: number, linkAt?: number | null): StartupTiming {
    return {
        // A link older than a minute is not this start's (a kept source, a clock change).
        linkAt: linkAt != null && linkAt <= sessionAt && sessionAt - linkAt < 60_000 ? linkAt : null,
        sessionAt,
        marks: {},
        requestsBeforeFirstFrame: null,
        headerRequests: 0,
        headerBytes: 0,
        firstSubtitles: null,
    }
}

/** The timing with `mark` set at `at`, unless it was already set (only the first time counts). */
export function markStartup(timing: StartupTiming, mark: StartupMark, at: number): StartupTiming {
    if (timing.marks[mark] !== undefined) return timing
    return { ...timing, marks: { ...timing.marks, [mark]: at } }
}

export function startupOrigin(timing: StartupTiming): number {
    return timing.linkAt ?? timing.sessionAt
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`

/** Milliseconds from `from` to `to` (marks, or the origin), or null while one is missing. */
function span(timing: StartupTiming, from: StartupMark | "origin", to: StartupMark): number | null {
    const start = from === "origin" ? startupOrigin(timing) : timing.marks[from]
    const end = timing.marks[to]
    return start === undefined || end === undefined ? null : Math.max(0, end - start)
}

/**
 * The durations that make up the wait for the first frame, in order:
 * link → player, the header, header → <video> source, the <video>'s own load.
 */
export function startupDurations(timing: StartupTiming) {
    return {
        toPlayer: timing.linkAt === null ? null : span(timing, "origin", "player"),
        header: span(timing, "player", "header"),
        toVideo: span(timing, "header", "plan"),
        videoLoad: span(timing, "plan", "playing"),
        firstFrame: span(timing, "origin", "playing"),
        firstTime: span(timing, "origin", "timeupdate"),
        metadata: span(timing, "loadstart", "loadedmetadata"),
        buffering: span(timing, "loadedmetadata", "canplay"),
        firstLines: span(timing, "origin", "firstLines"),
        fonts: span(timing, "origin", "fontsLoaded"),
    }
}

const show = (ms: number | null) => ms === null ? "..." : seconds(ms)

/** The lines for Playback stats: the total, what it is made of, then every step from the origin. */
export function formatStartupTiming(timing: StartupTiming): string[] {
    const d = startupDurations(timing)
    const origin = startupOrigin(timing)
    const from = timing.linkAt === null ? "player" : "link"
    const parts = [
        timing.linkAt === null ? null : `link → player ${show(d.toPlayer)}`,
        `header ${show(d.header)} (${timing.headerRequests} reads, ${(timing.headerBytes / 1024).toFixed(0)} KiB)`,
        `→ <video> ${show(d.toVideo)}`,
        `<video> load → first frame ${show(d.videoLoad)}`,
    ].filter(Boolean)
    const lines = [`startup: ${from} → first frame ${show(d.firstFrame)} (${parts.join(", ")}); CDN requests before it: ${timing.requestsBeforeFirstFrame ?? "..."}`]
    const step = ([mark, label]: typeof STARTUP_STEPS[number]) => {
        const at = timing.marks[mark]
        return `${label} ${at === undefined ? "..." : `+${seconds(at - origin)}`}`
    }
    const video = STARTUP_STEPS.filter(([mark]) => !AFTER_FIRST_FRAME.has(mark) && (mark !== "player" || timing.linkAt !== null))
    const after = STARTUP_STEPS.filter(([mark]) => AFTER_FIRST_FRAME.has(mark))
    lines.push(`startup steps (from ${from}): ${video.map(step).join(", ")}`)
    lines.push(`after the first frame (from ${from}): ${after.map(step).join(", ")}`)
    const first = formatFirstSubtitles(timing)
    if (first) lines.push(first)
    return lines
}

/**
 * The first subtitles' line in Playback stats, e.g. "first subtitles ready
 * 1180 ms (waited 0 ms / cap 1500 ms), track #7 es-419 at 0-20 s: 4 lines in
 * 2 reads". Ready is from the link; the cap counts from canplay, so "waited"
 * says how long play was really held. Null before the header was read.
 */
export function formatFirstSubtitles(timing: StartupTiming): string | null {
    const first = timing.firstSubtitles
    if (!first) return null
    if (first.skipped) return `first subtitles: no wait (${first.skipped})`
    const origin = startupOrigin(timing)
    const ready = first.readyAt === undefined ? "..." : `${first.readyAt - origin} ms`
    const waited = first.release ? `${first.release.waitedMs} ms` : "..."
    const parts = [`first subtitles ready ${ready} (waited ${waited} / cap ${first.capMs} ms)`]
    if (first.track !== undefined) {
        const from = first.fromSec ?? 0
        const window = `${Math.round(from)}-${Math.round(from + (first.windowSec ?? 0))} s`
        const read = first.lines === undefined ? "" : `: ${first.lines} lines in ${first.requests ?? 0} reads${first.missed ? `, ${first.missed} left for later` : ""}`
        parts.push(`track #${first.track}${first.trackLang ? ` ${first.trackLang}` : ""} at ${window}${read}`)
        // Nothing to read in the window: say where the track's next line is, so it isn't taken for a failure.
        if (first.cuesInWindow === 0) {
            parts.push(first.nextLineSec === null || first.nextLineSec === undefined ? "no line of the track from there on" : `no line of the track in it (next at ${first.nextLineSec.toFixed(1)} s)`)
        }
    } else if (first.lines !== undefined) {
        parts.push(`${first.lines} lines in ${first.requests ?? 0} reads${first.missed ? `, ${first.missed} left for later` : ""}`)
    }
    if (first.fonts) parts.push(first.fontsReady ? "fonts read along" : first.readyAt === undefined ? "fonts reading" : "fonts not read along")
    if (first.release?.reason === "cap") parts.push("cap reached: started without them")
    if (first.release?.reason === "cancelled") parts.push("the viewer started or paused first")
    if (first.error) parts.push(`error: ${first.error}`)
    return parts.join(", ")
}

/** One log line per start, in milliseconds from the origin, with no link. */
export function startupLogLine(timing: StartupTiming): string {
    const origin = startupOrigin(timing)
    const marks = STARTUP_STEPS
        .map(([mark]) => {
            const at = timing.marks[mark]
            return `${mark}=${at === undefined ? "-" : at - origin}`
        })
        .join(" ")
    const d = startupDurations(timing)
    return `Direct play startup (ms from ${timing.linkAt === null ? "player" : "link"}): firstFrame=${d.firstFrame ?? "-"} header=${d.header ?? "-"} `
        + `headerReads=${timing.headerRequests} videoLoad=${d.videoLoad ?? "-"} requestsBeforeFirstFrame=${timing.requestsBeforeFirstFrame ?? "-"} | ${marks}`
        + firstSubtitlesLog(timing)
}

/** " | first subtitles ready X ms (waited Y ms / cap Z ms) ..." for the log line, or "" before the header. */
function firstSubtitlesLog(timing: StartupTiming): string {
    const first = formatFirstSubtitles(timing)
    return first ? ` | ${first}` : ""
}

/**
 * Whether the start is over and can be logged: the video moved past its
 * start, and the subtitles and fonts that were going to come came (or
 * `waitedMs` is past `maxWaitMs`).
 */
export function startupSettled(timing: StartupTiming, expect: { subtitles: boolean; fonts: boolean }, now: number, maxWaitMs = 30_000): boolean {
    if (now - timing.sessionAt >= maxWaitMs) return true
    const { marks } = timing
    if (marks.timeupdate === undefined) return false
    if (expect.subtitles && marks.firstLines === undefined) return false
    if (expect.fonts && marks.fontsLoaded === undefined) return false
    return true
}
