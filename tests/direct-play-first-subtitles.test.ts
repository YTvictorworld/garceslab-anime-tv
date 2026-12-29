import assert from "node:assert/strict"
import test from "node:test"
import { readMkvIndex, type RangeReader } from "../src/features/direct-play/domain/mkv/mkv-demux.ts"
import { createSubtitleExtractor } from "../src/features/direct-play/domain/mkv/subtitle-extractor.ts"
import { createDirectPlayReaders } from "../src/features/direct-play/domain/direct-play-readers.ts"
import {
    attachmentsBytes,
    directPlayStartSec,
    windowCues,
    FIRST_FONTS_MAX_BYTES,
    FIRST_SUBTITLES_CAP_MS,
    FIRST_WINDOW_SEC,
    planFirstSubtitles,
    readFirstSubtitles,
    type StartTrack,
} from "../src/lib/player/direct-play-first-subtitles.ts"
import { createStartHold, START_HOLD_BEFORE_READY_LIMIT_MS, type StartHoldTimers } from "../modules/expo-mpv-player/src/web/start-hold.ts"
import type { MpvStartHoldRelease, MpvStreamedSubtitleLine } from "../modules/expo-mpv-player/src/MpvPlayer.types.ts"

/*
 * Issue #58: since #55 every subtitle read waited for the first frame, so a
 * line in the first second of an episode (a cold open), or one on screen at
 * the resume point, was not in the player when the picture appeared: it
 * showed up about a second late, or not at all.
 *
 * Now the shown track's lines of the first 20 s from the start position are
 * read while the <video> loads (with the header's unpaced reader, in small
 * reads), and play() waits for them, at most 1.5 s after the video could
 * start. With subtitles off or no text track nothing waits.
 *
 * The file is built here like a WEB-DL muxed by mkvmerge: 1 video track
 * (~1 MB a second), a Latin American Spanish and an English ASS track, a few
 * fonts, Cues at the end with CueRelativePosition and CueDuration.
 */

// --- a tiny Matroska writer -------------------------------------------------

function idBytes(id: number): number[] {
    const out: number[] = []
    for (let value = id; value > 0; value = Math.floor(value / 256)) out.unshift(value & 0xff)
    return out
}

function sizeBytes(size: number, length = 0): number[] {
    let n = length
    if (!n) for (n = 1; size >= 2 ** (7 * n) - 1; n++);
    const out: number[] = []
    let value = size
    for (let i = 0; i < n; i++) {
        out.unshift(value & 0xff)
        value = Math.floor(value / 256)
    }
    out[0] |= 0x80 >> (n - 1)
    return out
}

function el(id: number, data: number[] | Uint8Array, sizeLength = 0): number[] {
    const out = [...idBytes(id), ...sizeBytes(data.length, sizeLength)]
    for (const byte of data) out.push(byte)
    return out
}

function uint(id: number, value: number): number[] {
    const bytes: number[] = []
    for (let v = value; bytes.length === 0 || v > 0; v = Math.floor(v / 256)) bytes.unshift(v & 0xff)
    return el(id, bytes)
}

const text = (value: string) => [...new TextEncoder().encode(value)]

const VIDEO = 1
const SPA = 2
const ENG = 3
const CLUSTER_MS = 2000
/** Two video frames a cluster: about 1 MB a second, like a 1080p WEB-DL. */
const VIDEO_FRAME_BYTES = 1_000_000

type Line = { track: number; ms: number; durationMs: number; text: string }

type SubtitleTrackSpec = { number: number; language: string; ietf: string; name: string }

const TWO_TRACKS: SubtitleTrackSpec[] = [
    { number: SPA, language: "spa", ietf: "es-419", name: "Spanish (Latin America)" },
    { number: ENG, language: "eng", ietf: "en-US", name: "English" },
]

function buildFile(options: { clusters: number; lines: Line[]; fontBytes?: number[]; frameBytes?: number; subtitles?: SubtitleTrackSpec[]; audio?: boolean }): Uint8Array {
    const frameBytes = options.frameBytes ?? VIDEO_FRAME_BYTES
    const ebmlHeader = el(0x1a45dfa3, [...uint(0x4286, 1), ...el(0x4282, text("matroska")), ...uint(0x4287, 4), ...uint(0x4285, 2)])
    const duration = new Uint8Array(new Float32Array([options.clusters * CLUSTER_MS]).buffer).reverse()
    const info = el(0x1549a966, [...uint(0x2ad7b1, 1_000_000), ...el(0x4489, [...duration]), ...el(0x4d80, text("libebml")), ...el(0x5741, text("mkvmerge"))])
    const assHeader = text("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Font0,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    const subtitleTrack = (number: number, language: string, ietf: string, name: string) => el(0xae, [
        ...uint(0xd7, number), ...uint(0x73c5, number), ...uint(0x83, 0x11), ...el(0x86, text("S_TEXT/ASS")),
        ...el(0x22b59c, text(language)), ...el(0x22b59d, text(ietf)), ...el(0x536e, text(name)), ...el(0x63a2, assHeader),
    ])
    const tracks = el(0x1654ae6b, [
        ...el(0xae, [...uint(0xd7, VIDEO), ...uint(0x73c5, VIDEO), ...uint(0x83, 1), ...el(0x86, text("V_MPEG4/ISO/AVC")), ...el(0xe0, [...uint(0xb0, 1920), ...uint(0xba, 1080)])]),
        ...(options.audio ? el(0xae, [...uint(0xd7, 2), ...uint(0x73c5, 2), ...uint(0x83, 2), ...el(0x86, text("A_AAC")), ...el(0x22b59c, text("jpn"))]) : []),
        ...(options.subtitles ?? TWO_TRACKS).flatMap(track => subtitleTrack(track.number, track.language, track.ietf, track.name)),
    ])
    const fonts = options.fontBytes ?? [100_000, 150_000]
    const attachments = el(0x1941a469, fonts.flatMap((size, i) => el(0x61a7, [
        ...el(0x466e, text(`Font${i}.ttf`)), ...el(0x4660, text("font/ttf")), ...el(0x465c, new Array(size).fill(i + 1)), ...uint(0x46ae, i + 1),
    ])))
    const void4k = el(0xec, new Array(4000).fill(0))

    const seekEntry = (id: number, position: number) => el(0x4dbb, [...el(0x53ab, idBytes(id)), ...el(0x53ac, sizeBytes(position, 4).map((byte, i) => i === 0 ? byte & 0x0f : byte))])
    const seekHead = (cues: number) => {
        const size = el(0x114d9b74, [...seekEntry(0x1549a966, 0), ...seekEntry(0x1654ae6b, 0), ...seekEntry(0x1941a469, 0), ...seekEntry(0x1c53bb6b, 0)]).length
        const infoAt = size + void4k.length
        const tracksAt = infoAt + info.length
        const attachmentsAt = tracksAt + tracks.length
        return el(0x114d9b74, [...seekEntry(0x1549a966, infoAt), ...seekEntry(0x1654ae6b, tracksAt), ...seekEntry(0x1941a469, attachmentsAt), ...seekEntry(0x1c53bb6b, cues)])
    }
    const headSize = seekHead(0).length + void4k.length + info.length + tracks.length + attachments.length

    // The body as byte chunks: a long episode is hundreds of MB.
    const body: Uint8Array[] = []
    let bodyLength = 0
    const cuePoints: number[] = []
    let readOrder = 0
    const frameHeader = (relative: number) => [...idBytes(0xa3), ...sizeBytes(4 + frameBytes), 0x80 | VIDEO, (relative >> 8) & 0xff, relative & 0xff, 0x80]
    const frameData = new Uint8Array(frameBytes).fill(0x11)
    for (let n = 0; n < options.clusters; n++) {
        const ms = n * CLUSTER_MS
        const clusterPosition = headSize + bodyLength
        const parts: Uint8Array[] = [new Uint8Array(uint(0xe7, ms))]
        let dataLength = parts[0].length
        const add = (part: Uint8Array) => {
            parts.push(part)
            dataLength += part.length
        }
        const frame = (relative: number) => {
            add(new Uint8Array(frameHeader(relative)))
            add(frameData)
        }
        const inCluster = options.lines.filter(line => line.ms >= ms && line.ms < ms + CLUSTER_MS).sort((a, b) => a.ms - b.ms)
        const subtitle = (line: Line) => {
            const relative = line.ms - ms
            cuePoints.push(...el(0xbb, [...uint(0xb3, line.ms), ...el(0xb7, [...uint(0xf7, line.track), ...uint(0xf1, clusterPosition), ...uint(0xf0, dataLength), ...uint(0xb2, line.durationMs)])]))
            const packet = text(`${readOrder++},0,Default,,0,0,0,,${line.text}`)
            add(new Uint8Array(el(0xa0, [...el(0xa1, [0x80 | line.track, (relative >> 8) & 0xff, relative & 0xff, 0x00, ...packet]), ...uint(0x9b, line.durationMs)])))
        }
        frame(0)
        for (const line of inCluster.filter(line => line.ms - ms < 1000)) subtitle(line)
        frame(1000)
        for (const line of inCluster.filter(line => line.ms - ms >= 1000)) subtitle(line)
        const header = new Uint8Array([...idBytes(0x1f43b675), ...sizeBytes(dataLength, 4)])
        for (const part of [header, ...parts]) {
            body.push(part)
            bodyLength += part.length
        }
    }
    const cues = new Uint8Array(el(0x1c53bb6b, cuePoints))
    const segment = new Uint8Array([...seekHead(headSize + bodyLength), ...void4k, ...info, ...tracks, ...attachments])
    assert.equal(segment.length, headSize)
    const segmentElement = new Uint8Array([...idBytes(0x18538067), ...sizeBytes(headSize + bodyLength + cues.length, 8)])
    const bytes = new Uint8Array(ebmlHeader.length + segmentElement.length + headSize + bodyLength + cues.length)
    let at = 0
    for (const part of [new Uint8Array(ebmlHeader), segmentElement, segment, ...body, cues]) {
        bytes.set(part, at)
        at += part.length
    }
    return bytes
}

/** Both tracks speak every 3 s; the cold open's first line is at 1.0 s. */
function dialogue(clusters: number, extra: Line[] = []): Line[] {
    const lines: Line[] = [...extra]
    for (let ms = 1000; ms < clusters * CLUSTER_MS; ms += 3000) {
        lines.push({ track: SPA, ms, durationMs: 2500, text: `es ${ms}` })
        lines.push({ track: ENG, ms, durationMs: 2500, text: `en ${ms}` })
    }
    return lines
}

const COLD_OPEN = buildFile({ clusters: 30, lines: dialogue(30) })

/**
 * A CDN with `latencyMs` per request (`slowMs` for reads in the clusters,
 * past `slowFrom`), recording every request.
 */
function cdnReader(bytes: Uint8Array, latencyMs: number, slow?: { from: number; ms: number }) {
    const requests: Array<{ start: number; length: number; at: number }> = []
    const began = Date.now()
    const reader: RangeReader = {
        read: (start, length) => {
            requests.push({ start, length, at: Date.now() - began })
            const ms = slow && start >= slow.from ? slow.ms : latencyMs
            return new Promise(resolve => setTimeout(() => resolve(bytes.subarray(start, Math.min(bytes.length, start + length))), ms))
        },
        size: () => bytes.length,
    }
    return { reader, requests }
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

const PREFS = {
    showSubtitles: true,
    preferredSubtitleLanguages: "es-419, spa, es, eng",
    ignoredSubtitleLabels: "signs & songs",
    autoPlay: true,
}

type StartOptions = {
    bytes: Uint8Array
    cdn: ReturnType<typeof cdnReader>
    startSec?: number
    prefs?: typeof PREFS
    /** When the <video> has its metadata and can play, from the moment it got the link. */
    loadedMetadataMs?: number
    canPlayMs?: number
    capMs?: number
}

/**
 * A direct-play start as the session runs it: the header, the streamed
 * tracks, the first lines read while the <video> loads (when the start waits
 * for them), the usual reads waiting for the first frame, and a <video> that
 * gets its metadata and can play at fixed times, with play() held by the web
 * player's start hold. Returns what the player had at the first frame.
 */
async function startEpisode(options: StartOptions) {
    const { cdn } = options
    const startSec = options.startSec ?? 0
    const prefs = options.prefs ?? PREFS
    const began = performance.now()
    const readers = createDirectPlayReaders(cdn.reader, { minGapMs: 0 })
    const index = await readMkvIndex(readers.startup)
    const headerRequests = cdn.requests.length
    const shown: MpvStreamedSubtitleLine[] = []
    const extractor = createSubtitleExtractor({ reader: readers.reader, index, onLines: lines => shown.push(...lines), backgroundGapMs: 0 })
    const tracks: StartTrack[] = index.tracks.filter(track => track.kind === "subtitle").map(track => ({
        number: track.number, lang: track.languageIETF || track.language, title: track.name, forced: track.forced, codec: track.codecId,
    }))
    const plan = planFirstSubtitles({ tracks, prefs, strategy: extractor.stats().strategy, attachmentsBytes: attachmentsBytes(index) })
    let fontsRead = false
    const ready = plan.wait
        ? readFirstSubtitles({
            extractor,
            reader: readers.startup,
            track: plan.track.number,
            startSec,
            loadFonts: plan.fonts ? async () => {
                fontsRead = true
                return true
            } : undefined,
        })
        : null
    extractor.seek(startSec)

    // The <video> gets the link now. Durations use the monotonic clock: a wall-clock jump during
    // the run (the host's time corrected) once read as a 19-hour first frame.
    const linkAt = performance.now()
    let release: MpvStartHoldRelease | null = null
    const firstFrame = await new Promise<number>((resolve) => {
        let canPlay = false
        let playing = false
        const play = () => {
            playing = true
            if (canPlay) resolve(performance.now())
        }
        let hold: ReturnType<typeof createStartHold> | null = null
        setTimeout(() => {
            if (ready) {
                hold = createStartHold({ ready, maxWaitMs: options.capMs ?? FIRST_SUBTITLES_CAP_MS, onRelease: (r) => { release = r } }, play)
                if (canPlay) hold.videoReady()
            } else {
                play()
            }
        }, options.loadedMetadataMs ?? 20)
        setTimeout(() => {
            canPlay = true
            hold?.videoReady()
            if (playing) resolve(performance.now())
        }, options.canPlayMs ?? 60)
    })
    const atFirstFrame = shown.slice()
    const requestsBeforeFirstFrame = cdn.requests.slice(headerRequests)
    readers.firstFrame.open()
    extractor.stop()
    return {
        index, plan, atFirstFrame, release: release as MpvStartHoldRelease | null, fontsRead, headerRequests, requestsBeforeFirstFrame,
        // From the link reaching the <video>, and from the start.
        firstFrameMs: firstFrame - linkAt,
        totalMs: firstFrame - began,
        extractor,
    }
}

const has = (lines: MpvStreamedSubtitleLine[], track: number, start: number) => lines.some(line => line.trackNumber === track && Math.abs(line.start - start) < 0.01)

// --- the regression ----------------------------------------------------------

test("regression #58: the cold open's first line (t = 1 s) is in the player when the first frame shows", async () => {
    const cdn = cdnReader(COLD_OPEN, 5)
    const start = await startEpisode({ bytes: COLD_OPEN, cdn })
    // Before: nothing was read before the first frame, so the line at 1 s came about a second after it.
    assert.ok(has(start.atFirstFrame, SPA, 1), `lines at the first frame: ${JSON.stringify(start.atFirstFrame.map(line => [line.trackNumber, line.start]))}`)
    assert.equal(start.release?.reason, "ready")
})

// --- the first window ----------------------------------------------------------

test("first start: the shown track's lines of the first 20 s are in before play, in a few small reads", async () => {
    const cdn = cdnReader(COLD_OPEN, 5)
    const start = await startEpisode({ bytes: COLD_OPEN, cdn })
    assert.ok(start.plan.wait)
    assert.equal(start.plan.wait && start.plan.track.number, SPA, "the preferred language (Latin American Spanish)")
    for (let ms = 1000; ms <= FIRST_WINDOW_SEC * 1000; ms += 3000) assert.ok(has(start.atFirstFrame, SPA, ms / 1000), `line at ${ms} ms`)
    // Nothing past the window yet: that is for the usual reads, after the first frame.
    assert.ok(!start.atFirstFrame.some(line => line.start > FIRST_WINDOW_SEC + 3), "only the first window")
    const reads = start.requestsBeforeFirstFrame
    assert.ok(reads.length >= 1 && reads.length <= 8, `${reads.length} reads`)
    const bytes = reads.reduce((sum, read) => sum + read.length, 0)
    // The window spans ~20 MB of video; its reads hold the subtitle blocks, not the video between them.
    assert.ok(bytes < 2 * 1024 * 1024, `${bytes} bytes read before the first frame`)
})

test("the first frame waits only as long as the first lines take: ready before canplay costs nothing", async () => {
    const cdn = cdnReader(COLD_OPEN, 5)
    const start = await startEpisode({ bytes: COLD_OPEN, cdn, loadedMetadataMs: 20, canPlayMs: 200 })
    assert.equal(start.release?.reason, "ready")
    assert.equal(start.release?.waitedMs, 0, "released before the video could play")
    assert.ok(start.firstFrameMs >= 195 && start.firstFrameMs < 400, `first frame ${start.firstFrameMs} ms after the link (canplay at 200)`)
})

test("slow subtitle reads: play starts at the cap without them, and never later", async () => {
    const firstCluster = (await readMkvIndex(createDirectPlayReaders(cdnReader(COLD_OPEN, 0).reader, { minGapMs: 0 }).startup)).firstClusterPosition!
    // Header reads are quick; reads in the clusters take 600 ms.
    const cdn = cdnReader(COLD_OPEN, 5, { from: firstCluster + 1024, ms: 600 })
    const start = await startEpisode({ bytes: COLD_OPEN, cdn, loadedMetadataMs: 20, canPlayMs: 60, capMs: 150 })
    assert.equal(start.release?.reason, "cap")
    assert.ok(start.release!.waitedMs >= 145 && start.release!.waitedMs < 350, `waited ${start.release!.waitedMs} ms`)
    assert.ok(start.firstFrameMs >= 205 && start.firstFrameMs < 450, `first frame ${start.firstFrameMs} ms (canplay 60 + cap 150)`)
    assert.ok(!has(start.atFirstFrame, SPA, 1), "started without them")
})

test("subtitles off: no wait and no subtitle read before the first frame", async () => {
    const cdn = cdnReader(COLD_OPEN, 5)
    const start = await startEpisode({ bytes: COLD_OPEN, cdn, prefs: { ...PREFS, showSubtitles: false } })
    assert.deepEqual(start.plan, { wait: false, reason: "subtitles off" })
    assert.equal(start.release, null)
    assert.equal(start.requestsBeforeFirstFrame.length, 0)
    assert.ok(start.firstFrameMs < 300, `first frame at canplay (${start.firstFrameMs} ms)`)
})

test("no text subtitle track, or autoplay off: no wait", () => {
    const base = { prefs: PREFS, strategy: "cues", attachmentsBytes: null }
    assert.deepEqual(planFirstSubtitles({ ...base, tracks: [] }), { wait: false, reason: "no text subtitle track" })
    const tracks: StartTrack[] = [{ number: 2, lang: "spa", codec: "S_TEXT/ASS" }]
    assert.deepEqual(planFirstSubtitles({ ...base, tracks, prefs: { ...PREFS, autoPlay: false } }), { wait: false, reason: "autoplay off" })
    assert.deepEqual(planFirstSubtitles({ ...base, tracks, strategy: "scan" }), { wait: false, reason: "the Cues don't index the subtitles" })
    assert.deepEqual(planFirstSubtitles({ ...base, tracks: [{ number: 2, lang: "spa", title: "Signs & Songs", codec: "S_TEXT/ASS" }] }), { wait: false, reason: "no track to show" })
})

test("no track in a preferred language: the first full track is the one waited for, as the player shows it", () => {
    const tracks: StartTrack[] = [
        { number: 3, lang: "fre", title: "Signs & Songs", codec: "S_TEXT/ASS" },
        { number: 4, lang: "fre", title: "Dialogue", codec: "S_TEXT/ASS" },
    ]
    const plan = planFirstSubtitles({ tracks, prefs: PREFS, strategy: "cues", attachmentsBytes: null })
    assert.ok(plan.wait)
    assert.equal(plan.wait && plan.track.number, 4)
})

test("fonts are read along only when the set is small enough", () => {
    const tracks: StartTrack[] = [{ number: 2, lang: "spa", codec: "S_TEXT/ASS" }]
    const plan = (bytes: number | null) => planFirstSubtitles({ tracks, prefs: PREFS, strategy: "cues", attachmentsBytes: bytes })
    assert.deepEqual(plan(2 * 1024 * 1024), { wait: true, track: tracks[0], fonts: true })
    assert.deepEqual(plan(FIRST_FONTS_MAX_BYTES + 1), { wait: true, track: tracks[0], fonts: false }, "a 13 MiB WEB-DL font set stays after the first frame")
    assert.deepEqual(plan(null), { wait: true, track: tracks[0], fonts: false })
    const srt = planFirstSubtitles({ tracks: [{ number: 2, lang: "spa", codec: "S_TEXT/UTF8" }], prefs: PREFS, strategy: "cues", attachmentsBytes: 1000 })
    assert.deepEqual(srt, { wait: true, track: { number: 2, lang: "spa", codec: "S_TEXT/UTF8" }, fonts: false })
})

test("small fonts are read with the first lines, before play", async () => {
    const cdn = cdnReader(COLD_OPEN, 5)
    const start = await startEpisode({ bytes: COLD_OPEN, cdn })
    assert.ok(start.plan.wait && start.plan.fonts)
    assert.equal(start.fontsRead, true)
})

test("resume mid-file: the lines around the resume point, including one already on screen, are in before play", async () => {
    const extra: Line[] = [
        // Starts 2 s before the resume point and is still on screen there.
        { track: SPA, ms: 597_500, durationMs: 4000, text: "on screen at the resume point" },
        { track: SPA, ms: 601_200, durationMs: 2000, text: "right after it" },
    ]
    const bytes = buildFile({ clusters: 320, lines: dialogue(320, extra), frameBytes: 200_000 })
    const cdn = cdnReader(bytes, 5)
    const start = await startEpisode({ bytes, cdn, startSec: 599.5 })
    assert.ok(has(start.atFirstFrame, SPA, 597.5), "the line on screen at the resume point")
    assert.ok(has(start.atFirstFrame, SPA, 601.2))
    assert.ok(!start.atFirstFrame.some(line => line.start < 590), "nothing from the start of the file")
    const firstCluster = start.index.firstClusterPosition!
    const near = start.requestsBeforeFirstFrame.every(read => read.start > firstCluster + 280 * 2 * 200_000)
    assert.ok(near, `reads near the resume point: ${JSON.stringify(start.requestsBeforeFirstFrame)}`)
    assert.equal(start.release?.reason, "ready")
})

test("after the first frame the usual reads don't read the first window again", async () => {
    const cdn = cdnReader(COLD_OPEN, 1)
    const readers = createDirectPlayReaders(cdn.reader, { minGapMs: 0 })
    const index = await readMkvIndex(readers.startup)
    const header = cdn.requests.length
    const lines: MpvStreamedSubtitleLine[] = []
    const extractor = createSubtitleExtractor({ reader: readers.reader, index, onLines: received => lines.push(...received), backgroundGapMs: 0 })
    const ready = readFirstSubtitles({ extractor, reader: readers.startup, track: SPA, startSec: 0 })
    extractor.seek(0)
    const result = await ready
    assert.ok(result.lines > 0)
    readers.firstFrame.open()
    while (!extractor.stats().finished) {
        await sleep(5)
        await extractor.idle()
    }
    extractor.stop()
    const reads = cdn.requests.slice(header).sort((a, b) => a.start - b.start)
    for (let i = 1; i < reads.length; i++) {
        assert.ok(reads[i].start >= reads[i - 1].start + reads[i - 1].length, `bytes read twice: ${JSON.stringify([reads[i - 1], reads[i]])}`)
    }
    // Every line still arrives once, on both tracks.
    const expected = dialogue(30).length
    assert.equal(lines.length, expected)
    assert.equal(extractor.stats().dropped, 0)
})

test("a failed first-window read never keeps the video from starting", async () => {
    const cdn = cdnReader(COLD_OPEN, 1)
    const readers = createDirectPlayReaders(cdn.reader, { minGapMs: 0 })
    const index = await readMkvIndex(readers.startup)
    const extractor = createSubtitleExtractor({ reader: readers.reader, index, onLines: () => {}, backgroundGapMs: 0 })
    const broken: RangeReader = { read: async () => { throw new Error("network down") }, size: () => null }
    const result = await readFirstSubtitles({ extractor, reader: broken, track: SPA, startSec: 0 })
    assert.equal(result.lines, 0)
    assert.ok(result.missed > 0)
    extractor.stop()
})

// --- the start hold ----------------------------------------------------------

function fakeTimers() {
    let now = 0
    let nextId = 1
    const pending = new Map<number, { at: number; callback: () => void }>()
    const timers: StartHoldTimers = {
        now: () => now,
        setTimeout: (callback, ms) => {
            const id = nextId++
            pending.set(id, { at: now + ms, callback })
            return id
        },
        clearTimeout: handle => pending.delete(handle as number),
    }
    const advance = async (ms: number) => {
        const until = now + ms
        for (;;) {
            const due = [...pending.entries()].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0]
            if (!due) break
            pending.delete(due[0])
            now = due[1].at
            due[1].callback()
            await Promise.resolve()
        }
        now = until
        await Promise.resolve()
    }
    return { timers, advance }
}

function deferred() {
    let resolve: () => void = () => {}
    let reject: (error: Error) => void = () => {}
    const promise = new Promise<void>((done, fail) => {
        resolve = done
        reject = fail
    })
    return { promise, resolve, reject }
}

test("start hold: ready before the video can play starts it at once, waited 0", async () => {
    const { timers, advance } = fakeTimers()
    const ready = deferred()
    const releases: MpvStartHoldRelease[] = []
    let started = 0
    createStartHold({ ready: ready.promise, maxWaitMs: 1500, onRelease: r => releases.push(r) }, () => started++, { timers })
    await advance(300)
    ready.resolve()
    await advance(0)
    assert.equal(started, 1)
    assert.deepEqual(releases, [{ reason: "ready", waitedMs: 0, heldMs: 300 }])
})

test("start hold: ready after canplay, within the cap: waited is the time past canplay", async () => {
    const { timers, advance } = fakeTimers()
    const ready = deferred()
    const releases: MpvStartHoldRelease[] = []
    let started = 0
    const hold = createStartHold({ ready: ready.promise, maxWaitMs: 1500, onRelease: r => releases.push(r) }, () => started++, { timers })
    await advance(200)
    hold.videoReady()
    await advance(400)
    assert.equal(started, 0)
    ready.resolve()
    await advance(0)
    assert.equal(started, 1)
    assert.deepEqual(releases, [{ reason: "ready", waitedMs: 400, heldMs: 600 }])
})

test("start hold: never ready, play starts at the cap after canplay", async () => {
    const { timers, advance } = fakeTimers()
    const releases: MpvStartHoldRelease[] = []
    let started = 0
    const hold = createStartHold({ ready: new Promise(() => {}), maxWaitMs: FIRST_SUBTITLES_CAP_MS, onRelease: r => releases.push(r) }, () => started++, { timers })
    await advance(100)
    hold.videoReady()
    await advance(FIRST_SUBTITLES_CAP_MS - 1)
    assert.equal(started, 0)
    await advance(1)
    assert.equal(started, 1)
    assert.deepEqual(releases, [{ reason: "cap", waitedMs: FIRST_SUBTITLES_CAP_MS, heldMs: 100 + FIRST_SUBTITLES_CAP_MS }])
    assert.equal(FIRST_SUBTITLES_CAP_MS, 1500)
})

test("start hold: no canplay at all, play starts after the limit anyway", async () => {
    const { timers, advance } = fakeTimers()
    let started = 0
    const releases: MpvStartHoldRelease[] = []
    createStartHold({ ready: new Promise(() => {}), maxWaitMs: 1500, onRelease: r => releases.push(r) }, () => started++, { timers })
    await advance(START_HOLD_BEFORE_READY_LIMIT_MS)
    assert.equal(started, 1)
    assert.equal(releases[0].reason, "cap")
})

test("start hold: a failed read releases it; the viewer playing or pausing cancels it; it starts once", async () => {
    {
        const { timers, advance } = fakeTimers()
        const ready = deferred()
        let started = 0
        createStartHold({ ready: ready.promise, maxWaitMs: 1500 }, () => started++, { timers })
        ready.reject(new Error("read failed"))
        await advance(0)
        await advance(5000)
        assert.equal(started, 1)
    }
    {
        const { timers, advance } = fakeTimers()
        const ready = deferred()
        const releases: MpvStartHoldRelease[] = []
        let started = 0
        const hold = createStartHold({ ready: ready.promise, maxWaitMs: 1500, onRelease: r => releases.push(r) }, () => started++, { timers })
        hold.videoReady()
        hold.cancel()
        ready.resolve()
        await advance(5000)
        assert.equal(started, 0, "the viewer's own play or pause wins")
        assert.equal(releases.length, 1)
        assert.equal(releases[0].reason, "cancelled")
        assert.equal(hold.isHolding(), false)
    }
})

// --- a Crunchyroll multi-sub release (issue #58, TV test of the first build) ------

/*
 * Video #1, audio #2, six ASS tracks #3-#8 with the preferred es-419 fifth
 * (#7), every subtitle block in the Cues (one CueTrackPositions per track,
 * several per CuePoint when tracks share a time). The first build showed
 * "0 lines in 0 reads" on such a file; this checks the first window there.
 */
const CR_TRACKS: SubtitleTrackSpec[] = [
    { number: 3, language: "eng", ietf: "en-US", name: "English" },
    { number: 4, language: "chi", ietf: "zh-Hant", name: "繁體中文" },
    { number: 5, language: "ind", ietf: "id-ID", name: "Bahasa Indonesia" },
    { number: 6, language: "por", ietf: "pt-BR", name: "Português (Brasil)" },
    { number: 7, language: "spa", ietf: "es-419", name: "Español (América Latina)" },
    { number: 8, language: "tha", ietf: "th-TH", name: "ไทย" },
]

function crLines(firstMs: number, clusters: number): Line[] {
    const lines: Line[] = []
    for (let ms = firstMs; ms < clusters * CLUSTER_MS; ms += 4000) {
        for (const track of CR_TRACKS) lines.push({ track: track.number, ms, durationMs: 2000, text: `${track.ietf} ${ms}` })
    }
    return lines
}

test("CR multi-sub release: the preferred es-419 track (5th of 6) gets its first line at 8.4 s before play", async () => {
    const bytes = buildFile({ clusters: 30, lines: crLines(8400, 30), subtitles: CR_TRACKS, audio: true, frameBytes: 300_000 })
    const cdn = cdnReader(bytes, 5)
    const start = await startEpisode({ bytes, cdn })
    assert.ok(start.plan.wait, JSON.stringify(start.plan))
    assert.equal(start.plan.wait && start.plan.track.number, 7)
    assert.ok(has(start.atFirstFrame, 7, 8.4), `lines at the first frame: ${JSON.stringify(start.atFirstFrame.map(line => [line.trackNumber, line.start]))}`)
    assert.equal(start.release?.reason, "ready")
})

test("regression #58 (TV test): Continue watching resumes from the watch history, and the first lines are read there", async () => {
    // A CR release that opens with the OP: no es-419 line before 95 s. The episode was left at 600 s.
    const lines = crLines(95_000, 320).filter(line => line.ms < 590_000 || line.ms > 640_000)
    lines.push(...CR_TRACKS.map(track => ({ track: track.number, ms: 600_500, durationMs: 2000, text: `${track.ietf} at the resume point` })))
    const bytes = buildFile({ clusters: 320, lines, subtitles: CR_TRACKS, audio: true, frameBytes: 100_000 })

    // The stream from Continue watching carries no position; the watch history has 600 s.
    const startSec = directPlayStartSec(undefined, 600)
    assert.equal(startSec, 600)

    const start = await startEpisode({ bytes, cdn: cdnReader(bytes, 5), startSec })
    assert.ok(has(start.atFirstFrame, 7, 600.5), "the es-419 line at the resume point is in before play")
    assert.equal(start.release?.reason, "ready")
    assert.ok(windowCues(start.index, 7, startSec).inWindow > 0)

    // What the first build did: the window at 0, where this episode has no line ("0 lines in 0 reads").
    assert.deepEqual(windowCues(start.index, 7, 0), { inWindow: 0, nextLineSec: 95 })
    const atZero = await startEpisode({ bytes, cdn: cdnReader(bytes, 5), startSec: 0 })
    assert.equal(atZero.requestsBeforeFirstFrame.length, 0)
    assert.ok(!atZero.atFirstFrame.some(line => line.trackNumber === 7))
})

test("the start position: the source's own first, then the watch history, never a bad number", () => {
    assert.equal(directPlayStartSec(120, 600), 120, "a retry's position wins")
    assert.equal(directPlayStartSec(undefined, 600), 600)
    assert.equal(directPlayStartSec(0, 600), 600)
    assert.equal(directPlayStartSec(undefined, null), 0)
    assert.equal(directPlayStartSec(undefined, Number.NaN), 0)
    assert.equal(directPlayStartSec(Number.NaN, undefined), 0)
})
