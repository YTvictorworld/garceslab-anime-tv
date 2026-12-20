import assert from "node:assert/strict"
import test from "node:test"
import { type MkvIndex, readMkvIndex, type RangeReader } from "../src/features/direct-play/domain/mkv/mkv-demux.ts"
import { coalesceAround, createSubtitleExtractor, type ExtractorOptions } from "../src/features/direct-play/domain/mkv/subtitle-extractor.ts"
import type { MpvStreamedSubtitleLine } from "../modules/expo-mpv-player/src/MpvPlayer.types.ts"

/*
 * Direct play reads the subtitle lines around the playhead first, then the
 * rest of the file in the background: forward to the end, then back from the
 * playhead to the start. The forward reads merge close subtitle blocks into
 * one large read; the backward pass used to read one block per request, so a
 * resume mid-file cost about one CDN request per earlier line (issue #50:
 * ~1,200 instead of ~66 on a real episode). These files are built here, with
 * made-up lines: a video track, four ASS tracks and Cues for every subtitle
 * block, like a WEB-DL muxed by mkvmerge.
 */

// --- a tiny Matroska writer -------------------------------------------------

function idBytes(id: number): number[] {
    const out: number[] = []
    for (let value = id; value > 0; value = Math.floor(value / 256)) out.unshift(value & 0xff)
    return out
}

/** An EBML size in exactly `length` bytes. */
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
const SUB_TRACKS = [2, 3, 4, 5]
const CLUSTER_MS = 5000
const CLUSTERS = 120
/** Line times inside each cluster. */
const LINE_OFFSETS_MS = [1000, 3000]
const VIDEO_FRAME_BYTES = 8000

type Built = { bytes: Uint8Array; lines: Array<{ track: number; ms: number; text: string }>; durationSec: number }

/** 120 clusters of 5 s (10 minutes): video, a line per track at +1 s, video, a line per track at +3 s, video. */
function buildFile(): Built {
    const lines: Built["lines"] = []
    const ebmlHeader = el(0x1a45dfa3, [...uint(0x4286, 1), ...el(0x4282, text("matroska")), ...uint(0x4287, 4), ...uint(0x4285, 2)])
    // Duration (a 4-byte float) of 600 000 ms.
    const duration = new Uint8Array(new Float32Array([CLUSTERS * CLUSTER_MS]).buffer).reverse()
    const info = el(0x1549a966, [...uint(0x2ad7b1, 1_000_000), ...el(0x4489, [...duration]), ...el(0x4d80, text("test")), ...el(0x5741, text("test"))])
    const assHeader = text("[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Arial,40\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    const tracks = el(0x1654ae6b, [
        ...el(0xae, [...uint(0xd7, VIDEO), ...uint(0x73c5, VIDEO), ...uint(0x83, 1), ...el(0x86, text("V_UNCOMPRESSED")), ...el(0xe0, [...uint(0xb0, 64), ...uint(0xba, 64)])]),
        ...SUB_TRACKS.flatMap(number => el(0xae, [
            ...uint(0xd7, number), ...uint(0x73c5, number), ...uint(0x83, 0x11), ...el(0x86, text("S_TEXT/ASS")), ...el(0x22b59c, text("spa")), ...el(0x63a2, assHeader),
        ])),
    ])

    const videoFrame = (relative: number) => el(0xa3, [0x80 | VIDEO, (relative >> 8) & 0xff, relative & 0xff, 0x80, ...new Array(VIDEO_FRAME_BYTES).fill(0x11)])
    const subtitle = (track: number, clusterMs: number, relative: number) => {
        const line = `Línea ${lines.length + 1}, pista ${track}`
        lines.push({ track, ms: clusterMs + relative, text: line })
        const packet = text(`${lines.length},0,Default,,0,0,0,,${line}`)
        return el(0xa0, [...el(0xa1, [0x80 | track, (relative >> 8) & 0xff, relative & 0xff, 0x00, ...packet]), ...uint(0x9b, 1500)])
    }

    type Item = { bytes: number[]; cue?: { track: number; ms: number } }
    const seekEntry = (id: number, position: number) => el(0x4dbb, [...el(0x53ab, idBytes(id)), ...el(0x53ac, sizeBytes(position, 4).map((byte, i) => i === 0 ? byte & 0x0f : byte))])
    const seekHead = (cuesPosition: number) => el(0x114d9b74, [...seekEntry(0x1549a966, 0), ...seekEntry(0x1654ae6b, 0), ...seekEntry(0x1c53bb6b, cuesPosition)])
    const headSize = seekHead(0).length + info.length + tracks.length
    const body: number[] = []
    const cuePoints: number[] = []
    for (let n = 0; n < CLUSTERS; n++) {
        const ms = n * CLUSTER_MS
        const items: Item[] = [{ bytes: videoFrame(0) }]
        for (const offset of LINE_OFFSETS_MS) {
            items.push(...SUB_TRACKS.map(track => ({ bytes: subtitle(track, ms, offset), cue: { track, ms: ms + offset } })))
            items.push({ bytes: videoFrame(offset + 40) })
        }
        const clusterPosition = headSize + body.length
        const data: number[] = uint(0xe7, ms)
        for (const item of items) {
            if (item.cue) {
                cuePoints.push(...el(0xbb, [...uint(0xb3, item.cue.ms), ...el(0xb7, [
                    ...uint(0xf7, item.cue.track), ...uint(0xf1, clusterPosition), ...uint(0xf0, data.length), ...uint(0xb2, 1500),
                ])]))
            }
            for (const byte of item.bytes) data.push(byte)
        }
        for (const byte of el(0x1f43b675, data, 3)) body.push(byte)
    }
    const cuesPosition = headSize + body.length
    const head = seekHead(cuesPosition)
    const fixedHead = el(0x114d9b74, [...seekEntry(0x1549a966, head.length), ...seekEntry(0x1654ae6b, head.length + info.length), ...seekEntry(0x1c53bb6b, cuesPosition)])
    assert.equal(fixedHead.length, head.length)
    const segment = new Uint8Array(fixedHead.length + info.length + tracks.length + body.length)
    segment.set(fixedHead, 0)
    segment.set(info, fixedHead.length)
    segment.set(tracks, fixedHead.length + info.length)
    segment.set(body, headSize)
    const cues = el(0x1c53bb6b, cuePoints)
    const segmentElement = [...idBytes(0x18538067), ...sizeBytes(segment.length + cues.length, 8)]
    const bytes = new Uint8Array(ebmlHeader.length + segmentElement.length + segment.length + cues.length)
    bytes.set(ebmlHeader, 0)
    bytes.set(segmentElement, ebmlHeader.length)
    bytes.set(segment, ebmlHeader.length + segmentElement.length)
    bytes.set(cues, ebmlHeader.length + segmentElement.length + segment.length)
    return { bytes, lines, durationSec: CLUSTERS * CLUSTER_MS / 1000 }
}

const FILE = buildFile()
/** Reads of ~2.5 clusters: the file's 64 KiB caps play the part of the TV's 2 MiB gap and 6 MiB read on a 1.2 GB episode. */
const CAPS = { mergeGapBytes: 16 * 1024, maxReadBytes: 64 * 1024 } satisfies Partial<ExtractorOptions>

function memoryReader(bytes: Uint8Array, onRead?: (start: number, length: number) => void) {
    const calls: Array<[number, number]> = []
    const reader: RangeReader & { calls: typeof calls } = {
        calls,
        read: async (start, length) => {
            if (calls.length >= 5000) throw new Error("Too many reads")
            calls.push([start, length])
            onRead?.(start, length)
            return bytes.subarray(start, Math.min(bytes.length, start + length))
        },
        size: () => bytes.length,
    }
    return reader
}

async function indexOf(file: Built) {
    return readMkvIndex(memoryReader(file.bytes))
}

/** Times (s) of the subtitle blocks a read [start, start + length) holds. */
function timesIn(index: MkvIndex, start: number, length: number) {
    const scale = index.timestampScale / 1e9
    return index.cues
        .filter(cue => cue.relativePosition !== undefined && cue.track !== VIDEO)
        .filter((cue) => {
            const at = cue.clusterPosition + 7 + cue.relativePosition!
            return at >= start && at < start + length
        })
        .map(cue => cue.time * scale)
}

function checkAllLines(file: Built, lines: MpvStreamedSubtitleLine[]) {
    const got = new Set(lines.map(line => `${line.trackNumber}|${Math.round(line.start * 1000)}|${line.text}`))
    const missing = file.lines.filter(line => !got.has(`${line.track}|${line.ms}|${line.text}`))
    assert.deepEqual(missing.length, 0, `${missing.length} lines missing, first: ${JSON.stringify(missing.slice(0, 3))}`)
    assert.equal(lines.length, file.lines.length)
}

/** Resumes at `startSec` and lets the extractor read the whole file (no pacing, nothing buffering). */
async function resumeAt(startSec: number) {
    const index = await indexOf(FILE)
    const reader = memoryReader(FILE.bytes)
    const lines: MpvStreamedSubtitleLine[] = []
    const extractor = createSubtitleExtractor({
        reader, index, strategy: "cues", ...CAPS, foregroundSec: 30, backgroundGapMs: 0, sleep: async () => {}, isFatal: () => true,
        onLines: received => lines.push(...received),
    })
    extractor.seek(startSec)
    await extractor.idle()
    return { index, reader, lines, stats: extractor.stats() }
}

test("the read around a seed takes the close ranges before it, then after it, within the caps", () => {
    const ranges = [
        { minStart: 0, maxEnd: 100 },
        { minStart: 500, maxEnd: 600 },
        { minStart: 5000, maxEnd: 5100 },
        { minStart: 5200, maxEnd: 5300 },
        { minStart: 5400, maxEnd: 9000 },
    ]
    const around = (seed: number, gap: number, max: number) => {
        const read = coalesceAround(ranges, seed, gap, max)
        return [read.start, read.end, read.items.length]
    }
    assert.deepEqual(around(3, 1000, 10_000), [5000, 9000, 3])
    assert.deepEqual(around(1, 1000, 10_000), [0, 600, 2])
    assert.deepEqual(around(3, 1000, 1000), [5000, 5300, 2])
    assert.deepEqual(around(3, 10_000, 10_000), [0, 9000, 5])
    assert.deepEqual(around(1, 0, 10_000), [500, 600, 1])
})

test("resuming mid-file or near the end costs about as many reads as starting at 0, and every line comes", async () => {
    const counts: Record<string, number> = {}
    for (const [name, startSec] of [["start", 0], ["middle", FILE.durationSec / 2], ["near the end", FILE.durationSec - 20]] as const) {
        const { lines, stats } = await resumeAt(startSec)
        checkAllLines(FILE, lines)
        assert.equal(stats.dropped, 0, stats.errors.join("; "))
        assert.equal(stats.stopped, false, stats.errors.join("; "))
        assert.equal(stats.done, stats.total)
        assert.equal(stats.finished, true)
        counts[name] = stats.requests
    }
    // The blocks are 960 (120 clusters x 2 x 4 tracks): one read per block would be hundreds.
    assert.ok(counts.start >= 30 && counts.start <= 80, JSON.stringify(counts))
    for (const name of ["middle", "near the end"]) {
        assert.ok(counts[name] <= counts.start * 1.5 + 4, `${name}: ${JSON.stringify(counts)}`)
    }
    console.log(`subtitle reads: ${JSON.stringify(counts)}`)
})

test("regression (#50): the lines before a mid-file resume are read in large reads, not one block each", async () => {
    const { index, reader, stats } = await resumeAt(FILE.durationSec / 2)
    const behind = reader.calls.filter(([start, length]) => timesIn(index, start, length).some(time => time < FILE.durationSec / 2 - 10))
    const blocks = stats.total / 2
    assert.ok(behind.length <= blocks / 10, `${behind.length} reads for ${blocks} earlier blocks`)
})

test("the backward pass yields to a seek and stops while the video buffers", async () => {
    const index = await indexOf(FILE)
    const lines: MpvStreamedSubtitleLine[] = []
    const resume = FILE.durationSec / 2
    const seekTo = 100
    const reads: Array<{ times: number[]; after: "resume" | "seek" | "unpaused" }> = []
    let phase: "resume" | "seek" | "unpaused" = "resume"
    let backward = 0
    let extractor: ReturnType<typeof createSubtitleExtractor> | null = null
    const reader = memoryReader(FILE.bytes, (start, length) => {
        const times = timesIn(index, start, length)
        reads.push({ times, after: phase })
        // On the second read of the backward pass, the user seeks back and the video buffers.
        if (phase === "resume" && times.length > 0 && Math.max(...times) < resume - 10 && ++backward === 2) {
            phase = "seek"
            extractor!.setBackgroundPaused(true)
            extractor!.seek(seekTo)
        }
    })
    const sleeps: number[] = []
    extractor = createSubtitleExtractor({
        reader, index, strategy: "cues", ...CAPS, foregroundSec: 20, backgroundGapMs: 2000, isFatal: () => true,
        // Background reads pause first (here for no time) and plan again after it, so a seek comes first.
        sleep: async (ms) => {
            sleeps.push(ms)
        },
        onLines: received => lines.push(...received),
    })
    extractor.seek(resume)
    await extractor.idle()

    // The first read was the playhead's.
    assert.ok(reads[0].times.some(time => Math.abs(time - resume) <= 10), JSON.stringify(reads[0].times))
    assert.equal(phase, "seek", "the backward pass ran")
    // After the seek, the next read holds the lines at the new playhead, and only foreground reads follow while paused.
    const afterSeek = reads.filter(read => read.after === "seek")
    // The read in flight when the seek came is the one that triggered it (counted before the switch).
    assert.ok(afterSeek.length > 0)
    assert.ok(afterSeek[0].times.some(time => time >= seekTo - 10 && time <= seekTo + 10), JSON.stringify(afterSeek[0].times))
    for (const read of afterSeek) {
        assert.ok(read.times.length === 0 || Math.min(...read.times) <= seekTo + 20, `a background read while buffering: ${JSON.stringify(read.times)}`)
    }
    assert.ok(lines.some(line => Math.abs(line.start - seekTo) <= 5))
    assert.ok(lines.length < FILE.lines.length, "the rest waits for the video")

    phase = "unpaused"
    extractor.setBackgroundPaused(false)
    await extractor.idle()
    checkAllLines(FILE, lines)
    const stats = extractor.stats()
    assert.equal(stats.dropped, 0, stats.errors.join("; "))
    assert.ok(stats.requests <= 80, `${stats.requests} reads`)
})
