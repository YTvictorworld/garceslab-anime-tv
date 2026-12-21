/**
 * Garceslab Anime (#81): the TV player's floating "Skip intro" / "Skip outro"
 * button, Netflix-style. While the opening (or the ending) plays, one button
 * sits over the video in the bottom-right corner with the focus, so one OK
 * press skips it. These rules say when it shows and where it sits; the skip
 * times themselves come from useSkipData (chapters first, then AniSkip).
 * Pure, so tests load it directly.
 */

export interface SkipInterval {
    startTime: number
    endTime: number
}

export type SkipSegmentKind = "op" | "ed"

function plays(interval: SkipInterval | null | undefined, currentTime: number): boolean {
    if (!interval) return false
    const { startTime, endTime } = interval
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) return false
    return currentTime >= startTime && currentTime < endTime
}

/**
 * The opening or ending being played, for the whole of it (not only its first
 * seconds); null outside both, and always with *Auto skip OP / ED* on, which
 * skips them by itself. The opening wins if bad data makes both overlap.
 */
export function activeSkipSegment(options: {
    op: SkipInterval | null | undefined
    ed: SkipInterval | null | undefined
    currentTime: number
    autoSkipOpEd: boolean
}): SkipSegmentKind | null {
    const { op, ed, currentTime, autoSkipOpEd } = options
    if (autoSkipOpEd || !Number.isFinite(currentTime)) return null
    if (plays(op, currentTime)) return "op"
    if (plays(ed, currentTime)) return "ed"
    return null
}

/**
 * Names one opening or ending of one episode. A button used or dismissed
 * stays away only for that segment: seeking back into it later shows it again.
 */
export function skipSegmentKey(
    sourceId: string | number | null | undefined,
    kind: SkipSegmentKind,
    interval: SkipInterval,
): string {
    return `${sourceId ?? ""}|${kind}|${interval.startTime}|${interval.endTime}`
}

/**
 * Which floating button shows, if any. Never with the controls open (the
 * skip pill is in their row then), never while "Up next" shows (the card
 * wins, and has the focus), never over a panel, prompt or dialog (it would
 * take their focus), and not again for a segment it was used or dismissed in.
 */
export function floatingSkipButton(options: {
    segment: SkipSegmentKind | null
    segmentKey: string | null
    /** The segment where the button was used (or dismissed with Back). */
    usedKey: string | null
    controlsVisible: boolean
    upNextVisible: boolean
    /** A panel, prompt, dialog or picture in picture is open, or the player is leaving. */
    blocked: boolean
}): SkipSegmentKind | null {
    const { segment, segmentKey, usedKey, controlsVisible, upNextVisible, blocked } = options
    if (!segment || !segmentKey) return null
    if (controlsVisible || upNextVisible || blocked) return null
    if (usedKey !== null && usedKey === segmentKey) return null
    return segment
}

/** The phone keeps Seanime Tenji's small skip button for the first seconds of the segment only. */
export const PHONE_SKIP_SECONDS = 15

/**
 * The phone's skip button: only in the first 15 seconds of the opening or
 * ending, as before #81. It sits low over the video and can't be put away,
 * so it doesn't stay for the whole segment.
 */
export function phoneSkipShown(interval: SkipInterval | null | undefined, currentTime: number): boolean {
    if (!interval || !Number.isFinite(currentTime)) return false
    return currentTime >= interval.startTime && currentTime <= interval.startTime + PHONE_SKIP_SECONDS
}

/** mpv's sub-margin-y, at its 720p reference height (the webOS text subtitles use it too). */
const SUBTITLE_MARGIN_720 = 22
/** The line height of the webOS text subtitles. */
const SUBTITLE_LINE_HEIGHT = 1.25
/** Bottom subtitles are one or two lines; the button stays above two. */
const SUBTITLE_LINES = 2
/** Space between the top of the subtitles and the button, at 720p. */
const SUBTITLE_GAP_720 = 16
/** ASS subtitles (libass) ignore the size setting; their dialogue sits in about the bottom fifth. */
const MIN_BOTTOM_FRACTION = 0.22

/**
 * How far above the bottom of the screen the button sits, in pixels: above
 * two lines of bottom subtitles at the chosen size, and at least above the
 * bottom 22 % where ASS dialogue sits. The subtitles never have to move,
 * whatever draws them (text lines, libass or PGS images).
 */
export function skipButtonBottom(options: { screenHeight: number; subtitleFontSize: number }): number {
    const { screenHeight, subtitleFontSize } = options
    if (!(screenHeight > 0)) return 0
    const unit = screenHeight / 720
    const fontSize = subtitleFontSize > 0 ? subtitleFontSize : 48
    const subtitles = (SUBTITLE_MARGIN_720 + SUBTITLE_LINES * fontSize * SUBTITLE_LINE_HEIGHT + SUBTITLE_GAP_720) * unit
    return Math.round(Math.max(subtitles, screenHeight * MIN_BOTTOM_FRACTION))
}
