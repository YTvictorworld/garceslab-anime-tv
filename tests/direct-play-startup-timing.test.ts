import assert from "node:assert/strict"
import test from "node:test"
import {
    createStartupTiming,
    formatStartupTiming,
    markStartup,
    type StartupMark,
    startupDurations,
    startupLogLine,
    startupSettled,
    type StartupTiming,
} from "../src/features/direct-play/domain/direct-play-startup.ts"
import { directPlayDiagnostics, summarizeDiagnostics } from "../src/features/direct-play/domain/direct-play-diagnostics.ts"

/*
 * Issue #53: Playback stats (Info key) and the log show when each step of a
 * direct-play start happened, from the link reaching the TV to the first
 * frame, so the slow one can be read off the TV.
 */

const LINK = 1_000_000

function timing(marks: Partial<Record<StartupMark, number>>, linkAt: number | null = LINK): StartupTiming {
    let out = createStartupTiming(LINK + 400, linkAt)
    for (const [mark, ms] of Object.entries(marks)) out = markStartup(out, mark as StartupMark, LINK + ms)
    return { ...out, headerRequests: 3, headerBytes: 360 * 1024, requestsBeforeFirstFrame: 3 }
}

const STARTED = timing({
    player: 400, ebml: 600, seekhead: 600, tracks: 600, cues: 750, header: 760, plan: 800,
    loadstart: 850, loadedmetadata: 1900, canplay: 2800, playing: 3000, timeupdate: 3250, subtitleReads: 3000, firstLines: 3900,
})

test("the summary gives the total to the first frame and what it is made of", () => {
    const [total, steps, after] = formatStartupTiming(STARTED)
    assert.equal(total, "startup: link → first frame 3.00 s (link → player 0.40 s, header 0.36 s (3 reads, 360 KiB), → <video> 0.04 s, <video> load → first frame 2.20 s); CDN requests before it: 3")
    assert.equal(steps, "startup steps (from link): player +0.40 s, EBML +0.60 s, SeekHead +0.60 s, Tracks +0.60 s, Cues +0.75 s, header done +0.76 s, source to <video> +0.80 s, loadstart +0.85 s, loadedmetadata +1.90 s, canplay +2.80 s, first frame +3.00 s, t>0 +3.25 s")
    // Steps not reached yet show "...".
    assert.equal(after, "after the first frame (from link): subtitle reads +3.00 s, first subtitle lines +3.90 s, fonts read ..., fonts to libass ...")
})

test("without the link's time the player is the origin", () => {
    const t = timing({ player: 400, header: 900, plan: 950, playing: 2400 }, null)
    const [total, steps] = formatStartupTiming(t)
    assert.match(total, /^startup: player → first frame 2\.00 s \(header 0\.50 s/)
    assert.ok(!total.includes("link → player"))
    assert.match(steps, /^startup steps \(from player\): EBML .../)
})

test("a link time from another start (older than a minute, or later) is ignored", () => {
    assert.equal(createStartupTiming(LINK, LINK - 61_000).linkAt, null)
    assert.equal(createStartupTiming(LINK, LINK + 5).linkAt, null)
    assert.equal(createStartupTiming(LINK, LINK - 500).linkAt, LINK - 500)
})

test("only the first time a step happens counts", () => {
    const again = markStartup(STARTED, "playing", LINK + 9000)
    assert.equal(again, STARTED)
    assert.equal(startupDurations(again).firstFrame, 3000)
})

test("the log line has every step in ms from the link, and no URL", () => {
    const line = startupLogLine(STARTED)
    assert.equal(line, "Direct play startup (ms from link): firstFrame=3000 header=360 headerReads=3 videoLoad=2200 requestsBeforeFirstFrame=3 | "
        + "player=400 ebml=600 seekhead=600 tracks=600 cues=750 header=760 plan=800 loadstart=850 loadedmetadata=1900 canplay=2800 playing=3000 timeupdate=3250 "
        + "subtitleReads=3000 firstLines=3900 fontsRead=- fontsLoaded=-")
    assert.ok(!/https?:|token/i.test(line))
})

test("the start is logged once the video moved and the subtitles and fonts came, or after 30 s", () => {
    const now = LINK + 5000
    assert.equal(startupSettled(STARTED, { subtitles: true, fonts: true }, now), false, "fonts still coming")
    assert.equal(startupSettled(STARTED, { subtitles: true, fonts: false }, now), true)
    assert.equal(startupSettled(timing({ playing: 3000 }), { subtitles: false, fonts: false }, now), false, "not past the start yet")
    assert.equal(startupSettled(STARTED, { subtitles: true, fonts: true }, LINK + 400 + 30_000), true)
})

test("Playback stats show the startup lines after the retry count", () => {
    directPlayDiagnostics.reset("source-1")
    directPlayDiagnostics.update({ startup: STARTED })
    const lines = summarizeDiagnostics(directPlayDiagnostics.get())
    const at = lines.findIndex(line => line.startsWith("direct retries:"))
    assert.match(lines[at + 1], /^startup: link → first frame 3\.00 s/)
    assert.match(lines[at + 2], /^startup steps/)
    assert.match(lines[at + 3], /^after the first frame/)
    directPlayDiagnostics.reset(null)
})

/*
 * Issue #58: the first subtitle lines are read before play(), which waits for
 * them at most a capped time; Playback stats and the log say how long that
 * took and whether the cap was hit.
 */

const WITH_FIRST: StartupTiming = {
    ...STARTED,
    firstSubtitles: {
        capMs: 1500, track: 2, trackLang: "es-419", fromSec: 0, windowSec: 20, cuesInWindow: 4,
        fonts: true, fontsReady: true, readyAt: LINK + 1180, lines: 4, requests: 2, missed: 0,
        release: { reason: "ready", waitedMs: 0, at: LINK + 1900 },
    },
}

test("Playback stats show when the first subtitles were ready and how long play waited", () => {
    const lines = formatStartupTiming(WITH_FIRST)
    assert.equal(lines.length, 4)
    assert.equal(lines[3], "first subtitles ready 1180 ms (waited 0 ms / cap 1500 ms), track #2 es-419 at 0-20 s: 4 lines in 2 reads, fonts read along")
})

test("hitting the cap is shown plainly", () => {
    const capped: StartupTiming = { ...STARTED, firstSubtitles: { capMs: 1500, track: 2, trackLang: "es-419", fromSec: 0, windowSec: 20, cuesInWindow: 4, release: { reason: "cap", waitedMs: 1500, at: LINK + 4300 } } }
    assert.equal(formatStartupTiming(capped)[3], "first subtitles ready ... (waited 1500 ms / cap 1500 ms), track #2 es-419 at 0-20 s, cap reached: started without them")
    const late: StartupTiming = { ...capped, firstSubtitles: { ...capped.firstSubtitles!, readyAt: LINK + 4800, lines: 3, requests: 3, missed: 1 } }
    assert.equal(formatStartupTiming(late)[3], "first subtitles ready 4800 ms (waited 1500 ms / cap 1500 ms), track #2 es-419 at 0-20 s: 3 lines in 3 reads, 1 left for later, cap reached: started without them")
})

test("with subtitles off nothing waits, and Playback stats say why", () => {
    const off: StartupTiming = { ...STARTED, firstSubtitles: { capMs: 1500, skipped: "subtitles off" } }
    assert.equal(formatStartupTiming(off)[3], "first subtitles: no wait (subtitles off)")
})

test("the log line ends with the first subtitles step", () => {
    assert.ok(startupLogLine(WITH_FIRST).endsWith(" | first subtitles ready 1180 ms (waited 0 ms / cap 1500 ms), track #2 es-419 at 0-20 s: 4 lines in 2 reads, fonts read along"))
    // Before the header is read there is nothing to add.
    assert.ok(startupLogLine(STARTED).endsWith("fontsLoaded=-"))
})

test("the line names the track and window, and says where the next line is when the window has none", () => {
    const empty: StartupTiming = {
        ...STARTED,
        firstSubtitles: {
            capMs: 1500, track: 7, trackLang: "es-419", fromSec: 0, windowSec: 20, cuesInWindow: 0, nextLineSec: 95,
            readyAt: LINK + 1593, lines: 0, requests: 0, missed: 0, release: { reason: "ready", waitedMs: 0, at: LINK + 2800 },
        },
    }
    assert.equal(formatStartupTiming(empty)[3], "first subtitles ready 1593 ms (waited 0 ms / cap 1500 ms), track #7 es-419 at 0-20 s: 0 lines in 0 reads, no line of the track in it (next at 95.0 s)")
    const resumed: StartupTiming = { ...empty, firstSubtitles: { ...empty.firstSubtitles!, fromSec: 600, cuesInWindow: 5, nextLineSec: 600.5, lines: 30, requests: 4 } }
    assert.equal(formatStartupTiming(resumed)[3], "first subtitles ready 1593 ms (waited 0 ms / cap 1500 ms), track #7 es-419 at 600-620 s: 30 lines in 4 reads")
})
