import assert from "node:assert/strict"
import test from "node:test"
import { isFontAttachment, readAttachedFiles, readMkvIndex, type RangeReader } from "../src/features/direct-play/domain/mkv/mkv-demux.ts"
import { createPacedReader } from "../src/features/direct-play/domain/mkv/range-reader.ts"
import { createSubtitleExtractor } from "../src/features/direct-play/domain/mkv/subtitle-extractor.ts"
import { createDirectPlayReaders } from "../src/features/direct-play/domain/direct-play-readers.ts"
import type { MpvStreamedSubtitleLine } from "../modules/expo-mpv-player/src/MpvPlayer.types.ts"

/*
 * Issue #53: a debrid episode took ~12 s from the link to the first frame.
 * The <video> only got the link once the file's header was read, and that
 * read went through the subtitle reader's paced queue (1 s between
 * requests) one small read at a time: on a CR WEB-DL muxed by mkvmerge
 * (SeekHead, Info, Tracks, 13 MiB of font attachments, Chapters, clusters,
 * Cues at the end) that was 7 requests, 7 round trips and 6 pauses, ~6.1 s
 * over a 120 ms link before the <video> started loading; the header and the
 * Cues were each read twice (a 64-byte read, then 4 KiB from the same
 * place), and the subtitle and font reads (~6 MiB each) then went out while
 * the <video> loaded its first seconds.
 *
 * Now the header is read with no pacing, the Cues in parallel with the walk
 * past the attachments, each byte once: 3 requests in 2 round trips (~0.33 s
 * over the same link), and nothing for subtitles or fonts goes out before
 * the first frame. This file is built here like such a release: 1 video
 * track, 16 ASS tracks with a 40-style header, 3 font attachments past the
 * first read, chapters after them, Cues at the end.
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
const SUB_TRACKS = Array.from({ length: 16 }, (_, i) => i + 2)
const CLUSTER_MS = 2000
const CLUSTERS = 90
const VIDEO_FRAME_BYTES = 20_000
const FONT_BYTES = [300_000, 450_000, 200_000]

type Built = { bytes: Uint8Array; lines: number; fonts: number }

function buildFile(): Built {
    const ebmlHeader = el(0x1a45dfa3, [...uint(0x4286, 1), ...el(0x4282, text("matroska")), ...uint(0x4287, 4), ...uint(0x4285, 2)])
    const duration = new Uint8Array(new Float32Array([CLUSTERS * CLUSTER_MS]).buffer).reverse()
    const info = el(0x1549a966, [...uint(0x2ad7b1, 1_000_000), ...el(0x4489, [...duration]), ...el(0x4d80, text("libebml")), ...el(0x5741, text("mkvmerge"))])
    const styles = Array.from({ length: 40 }, (_, i) => `Style: S${i},Font${i % 3},48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1`).join("\n")
    const assHeader = text(`[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n${styles}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`)
    const tracks = el(0x1654ae6b, [
        ...el(0xae, [...uint(0xd7, VIDEO), ...uint(0x73c5, VIDEO), ...uint(0x83, 1), ...el(0x86, text("V_MPEG4/ISO/AVC")), ...el(0xe0, [...uint(0xb0, 1920), ...uint(0xba, 1080)])]),
        ...SUB_TRACKS.flatMap(number => el(0xae, [
            ...uint(0xd7, number), ...uint(0x73c5, number), ...uint(0x83, 0x11), ...el(0x86, text("S_TEXT/ASS")), ...el(0x22b59c, text("spa")), ...el(0x63a2, assHeader),
        ])),
    ])
    let seed = 7
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) & 0xff
    const attachments = el(0x1941a469, FONT_BYTES.flatMap((size, i) => el(0x61a7, [
        ...el(0x466e, text(`Font${i}.ttf`)), ...el(0x4660, text("font/ttf")), ...el(0x465c, Array.from({ length: size }, random)), ...uint(0x46ae, i + 1),
    ])))
    const chapters = el(0x1043a770, el(0x45b9, [0, 60_000, 120_000].flatMap(ms => el(0xb6, [...uint(0x91, ms * 1_000_000), ...el(0x80, el(0x85, text(`Part ${ms / 60_000 + 1}`)))]))))
    const void4k = el(0xec, new Array(4000).fill(0))
    const void100 = el(0xec, new Array(100).fill(0))

    const seekEntry = (id: number, position: number) => el(0x4dbb, [...el(0x53ab, idBytes(id)), ...el(0x53ac, sizeBytes(position, 4).map((byte, i) => i === 0 ? byte & 0x0f : byte))])
    const seekHead = (cues: number) => {
        const size = el(0x114d9b74, [...seekEntry(0x1549a966, 0), ...seekEntry(0x1654ae6b, 0), ...seekEntry(0x1941a469, 0), ...seekEntry(0x1043a770, 0), ...seekEntry(0x1c53bb6b, 0)]).length
        let at = size + void4k.length
        const infoAt = at
        at += info.length
        const tracksAt = at
        at += tracks.length
        const attachmentsAt = at
        at += attachments.length
        const chaptersAt = at
        return el(0x114d9b74, [...seekEntry(0x1549a966, infoAt), ...seekEntry(0x1654ae6b, tracksAt), ...seekEntry(0x1941a469, attachmentsAt), ...seekEntry(0x1043a770, chaptersAt), ...seekEntry(0x1c53bb6b, cues)])
    }
    const headSize = seekHead(0).length + void4k.length + info.length + tracks.length + attachments.length + chapters.length + void100.length

    let lines = 0
    const body: number[] = []
    const cuePoints: number[] = []
    for (let n = 0; n < CLUSTERS; n++) {
        const ms = n * CLUSTER_MS
        const clusterPosition = headSize + body.length
        const data: number[] = uint(0xe7, ms)
        const frame = (relative: number) => el(0xa3, [0x80 | VIDEO, (relative >> 8) & 0xff, relative & 0xff, 0x80, ...new Array(VIDEO_FRAME_BYTES).fill(0x11)])
        for (const byte of frame(0)) data.push(byte)
        for (const track of SUB_TRACKS) {
            const relative = 500
            lines++
            cuePoints.push(...el(0xbb, [...uint(0xb3, ms + relative), ...el(0xb7, [...uint(0xf7, track), ...uint(0xf1, clusterPosition), ...uint(0xf0, data.length), ...uint(0xb2, 1200)])]))
            const packet = text(`${lines},0,S1,,0,0,0,,Line ${lines} on ${track}`)
            for (const byte of el(0xa0, [...el(0xa1, [0x80 | track, (relative >> 8) & 0xff, relative & 0xff, 0x00, ...packet]), ...uint(0x9b, 1200)])) data.push(byte)
        }
        for (const byte of frame(1000)) data.push(byte)
        for (const byte of el(0x1f43b675, data, 3)) body.push(byte)
    }
    const cues = el(0x1c53bb6b, cuePoints)
    const segment = [...seekHead(headSize + body.length), ...void4k, ...info, ...tracks, ...attachments, ...chapters, ...void100]
    assert.equal(segment.length, headSize)
    const segmentElement = [...idBytes(0x18538067), ...sizeBytes(headSize + body.length + cues.length, 8)]
    const bytes = new Uint8Array(ebmlHeader.length + segmentElement.length + headSize + body.length + cues.length)
    let at = 0
    for (const part of [ebmlHeader, segmentElement, segment, body, cues]) {
        bytes.set(part, at)
        at += part.length
    }
    return { bytes, lines, fonts: FONT_BYTES.length }
}

const FILE = buildFile()

/**
 * A CDN with `latencyMs` per request. Each request records its round trip
 * ("wave"): one more than the latest wave that had finished when it was
 * sent, so requests sent together share a wave and the waves are the round
 * trips on the way.
 */
function latencyReader(bytes: Uint8Array, latencyMs: number) {
    const requests: Array<{ start: number; length: number; wave: number; at: number }> = []
    let finishedWave = 0
    const began = Date.now()
    const reader: RangeReader = {
        read: (start, length) => {
            const wave = finishedWave + 1
            requests.push({ start, length, wave, at: Date.now() - began })
            return new Promise((resolve) => {
                setTimeout(() => {
                    finishedWave = Math.max(finishedWave, wave)
                    resolve(bytes.subarray(start, Math.min(bytes.length, start + length)))
                }, latencyMs)
            })
        },
        size: () => bytes.length,
    }
    return { reader, requests }
}

function overlaps(requests: Array<{ start: number; length: number }>) {
    const sorted = [...requests].sort((a, b) => a.start - b.start)
    const out: string[] = []
    for (let i = 1; i < sorted.length; i++) {
        const before = sorted[i - 1]
        if (sorted[i].start < before.start + before.length) out.push(`${before.start}+${before.length} and ${sorted[i].start}+${sorted[i].length}`)
    }
    return out
}

test("the header of a WEB-DL with fonts is read in 2 round trips, 3 requests, each byte once", async () => {
    const cdn = latencyReader(FILE.bytes, 5)
    const { startup } = createDirectPlayReaders(cdn.reader, { minGapMs: 1000 })
    const index = await readMkvIndex(startup)

    assert.equal(index.tracks.length, 17)
    assert.equal(index.cues.length, FILE.lines)
    assert.equal(index.chapters.length, 3)
    assert.ok(index.attachmentsElement, "the attachments are located")
    assert.ok(index.firstClusterPosition !== null, "the first cluster is found")
    // Before: 7 requests in 7 round trips (and 6 pauses of 1 s), the header and the Cues each read twice.
    assert.ok(cdn.requests.length <= 3, `${cdn.requests.length} requests: ${JSON.stringify(cdn.requests)}`)
    assert.ok(Math.max(...cdn.requests.map(request => request.wave)) <= 2, `round trips: ${cdn.requests.map(request => request.wave).join(", ")}`)
    assert.deepEqual(overlaps(cdn.requests), [], "no byte is read twice")
})

test("the header reads are not paced: no 1 s gap before the <video> gets the link", async () => {
    const sleeps: number[] = []
    const cdn = latencyReader(FILE.bytes, 1)
    const { startup } = createDirectPlayReaders(cdn.reader, {
        minGapMs: 1000,
        sleep: async (ms) => {
            sleeps.push(ms)
        },
    })
    await readMkvIndex(startup)
    assert.deepEqual(sleeps, [])
})

test("startup plan: nothing waits on fonts or subtitles before play(), and they all come after the first frame", async () => {
    const cdn = latencyReader(FILE.bytes, 5)
    const readers = createDirectPlayReaders(cdn.reader, { minGapMs: 0 })

    // The session: the header, then the <video> gets the link (play()).
    const index = await readMkvIndex(readers.startup)
    const criticalPath = cdn.requests.length

    // What the session starts next, as it does: the extractor at the playhead, then the fonts.
    const lines: MpvStreamedSubtitleLine[] = []
    const extractor = createSubtitleExtractor({ reader: readers.reader, index, onLines: received => lines.push(...received), backgroundGapMs: 0 })
    extractor.seek(0)
    let fonts: Awaited<ReturnType<typeof readAttachedFiles>> | undefined
    const fontsRead = readAttachedFiles(readers.reader, index, { chunkBytes: 6 * 1024 * 1024 }).then((files) => {
        fonts = files
    })

    // The <video> loads: no subtitle or font request competes with it.
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal(cdn.requests.length, criticalPath, "no request before the first frame")
    assert.equal(lines.length, 0)
    assert.equal(fonts, undefined)
    assert.equal(extractor.stats().requests, 1, "the playhead's read is planned, waiting for the first frame")

    // First frame.
    readers.firstFrame.open()
    await fontsRead
    await extractor.idle()
    while (!extractor.stats().finished) {
        await new Promise(resolve => setTimeout(resolve, 5))
        await extractor.idle()
    }
    extractor.stop()

    assert.equal(lines.length, FILE.lines, "every line is read")
    assert.equal(extractor.stats().dropped, 0)
    assert.equal(fonts!.filter(isFontAttachment).length, FILE.fonts)
    // The playhead's subtitle read is the first one out after the first frame, the fonts right after it.
    const after = cdn.requests.slice(criticalPath)
    assert.ok(after.length >= 2)
    assert.equal(after[0].start >= index.firstClusterPosition!, true, "the subtitle read goes first")
    assert.equal(after[1].start, index.attachmentsElement!.start, "then the fonts")
})

test("the paced reader still spaces the subtitle reads once they start", async () => {
    const cdn = latencyReader(FILE.bytes, 1)
    const sleeps: number[] = []
    const readers = createDirectPlayReaders(cdn.reader, {
        minGapMs: 1000,
        sleep: async (ms) => {
            sleeps.push(ms)
        },
    })
    readers.firstFrame.open()
    await Promise.all([readers.reader.read(0, 10), readers.reader.read(100, 10)])
    assert.equal(sleeps.length, 1)
    assert.ok(sleeps[0] > 900)
})

test("over the relay service, header reads are cut into its 1 MiB calls", async () => {
    const cdn = latencyReader(FILE.bytes, 1)
    const { startup } = createDirectPlayReaders(cdn.reader, { minGapMs: 1000, maxCallBytes: () => 1024 * 1024 })
    const bytes = await startup.read(0, 2.5 * 1024 * 1024)
    assert.equal(bytes.length, 2.5 * 1024 * 1024)
    assert.deepEqual(cdn.requests.map(request => request.length), [1048576, 1048576, 524288])
})

test("a paced reader with no gap retries a 429 on its own", async () => {
    // What each header read gets: the CDN's backoff still applies.
    let calls = 0
    const reader = createPacedReader({
        read: async () => {
            calls++
            if (calls === 1) {
                const { RangeFetchError } = await import("../src/features/direct-play/domain/mkv/range-reader.ts")
                throw new RangeFetchError("http", "HTTP 429", 429, 10)
            }
            return new Uint8Array(4)
        },
        size: () => null,
    }, { minGapMs: 0, sleep: async () => {} })
    assert.equal((await reader.read(0, 4)).length, 4)
    assert.equal(calls, 2)
})
