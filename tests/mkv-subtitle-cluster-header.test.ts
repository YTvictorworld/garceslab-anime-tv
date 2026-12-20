import assert from "node:assert/strict"
import test from "node:test"
import { type MkvIndex, readMkvIndex, type RangeReader } from "../src/features/direct-play/domain/mkv/mkv-demux.ts"
import { createSubtitleExtractor } from "../src/features/direct-play/domain/mkv/subtitle-extractor.ts"
import type { MpvStreamedSubtitleLine } from "../modules/expo-mpv-player/src/MpvPlayer.types.ts"

/*
 * Direct play reads subtitle blocks where the Cues say they are: the cluster's
 * start plus the length of the cluster's header plus CueRelativePosition. That
 * header length (4 to 12 bytes) is unknown when the read doesn't include the
 * cluster's start, so the extractor tries the possible lengths.
 *
 * In a real release a video frame ended with the bytes A0 20 right before a
 * subtitle BlockGroup. Two bytes too early, "A0 20 A0 xx" reads as a
 * BlockGroup header whose first child is the real Block of the right track,
 * so the wrong header length was taken for the whole cluster and every other
 * subtitle block in it was dropped ("No subtitle block for the cue"): one line
 * missing on every track. These files are built here with made-up lines.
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
    return [...idBytes(id), ...sizeBytes(data.length, sizeLength), ...data]
}

function uint(id: number, value: number): number[] {
    const bytes: number[] = []
    for (let v = value; bytes.length === 0 || v > 0; v = Math.floor(v / 256)) bytes.unshift(v & 0xff)
    return el(id, bytes)
}

const text = (value: string) => [...new TextEncoder().encode(value)]

const VIDEO = 1
const SUB_TRACKS = [2, 3, 4]

type Built = { bytes: Uint8Array; lines: Array<{ track: number; ms: number; text: string }> }

/**
 * One video track and three ASS tracks, timestamps in ms. Cluster 1 (0 s) has
 * video and a line per track; cluster 2 (10 s) has a lot of video first, then
 * a line per track at 12 s and another at 14 s. Its header is 7 bytes (a
 * 3-byte size), like mkvmerge's clusters of about 1 MB. With `trap`, the
 * video frame right before the first subtitle block of cluster 2 ends in
 * A0 20.
 */
function buildFile({ trap }: { trap: boolean }): Built {
    const lines: Built["lines"] = []
    const ebmlHeader = el(0x1a45dfa3, [...uint(0x4286, 1), ...el(0x4282, text("matroska")), ...uint(0x4287, 4), ...uint(0x4285, 2)])
    const info = el(0x1549a966, [...uint(0x2ad7b1, 1_000_000), ...el(0x4489, [0x46, 0xea, 0x60, 0x00]), ...el(0x4d80, text("test")), ...el(0x5741, text("test"))])
    const assHeader = text("[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Arial,40\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    const tracks = el(0x1654ae6b, [
        ...el(0xae, [...uint(0xd7, VIDEO), ...uint(0x73c5, VIDEO), ...uint(0x83, 1), ...el(0x86, text("V_UNCOMPRESSED")), ...el(0xe0, [...uint(0xb0, 64), ...uint(0xba, 64)])]),
        ...SUB_TRACKS.flatMap(number => el(0xae, [
            ...uint(0xd7, number), ...uint(0x73c5, number), ...uint(0x83, 0x11), ...el(0x86, text("S_TEXT/ASS")), ...el(0x22b59c, text("spa")), ...el(0x63a2, assHeader),
        ])),
    ])

    const videoFrame = (relative: number, size: number, tail: number[] = []) => {
        const payload = new Array(size).fill(0x11)
        payload.splice(size - tail.length, tail.length, ...tail)
        return el(0xa3, [0x80 | VIDEO, (relative >> 8) & 0xff, relative & 0xff, 0x80, ...payload])
    }
    const subtitle = (track: number, clusterMs: number, relative: number, line: string) => {
        lines.push({ track, ms: clusterMs + relative, text: line })
        const packet = text(`${lines.length},0,Default,,0,0,0,,${line}`)
        // A 1-byte BlockGroup size, as for every short line.
        return el(0xa0, [...el(0xa1, [0x80 | track, (relative >> 8) & 0xff, relative & 0xff, 0x00, ...packet]), ...uint(0x9b, 1500)])
    }

    type Item = { bytes: number[]; cue?: { track: number; ms: number; duration: number } }
    const clusters: Array<{ ms: number; items: Item[] }> = [
        {
            ms: 0,
            items: [
                { bytes: videoFrame(0, 3000) },
                ...SUB_TRACKS.map(track => ({ bytes: subtitle(track, 0, 1000, `Primera línea, pista ${track}`), cue: { track, ms: 1000, duration: 1500 } })),
                { bytes: videoFrame(40, 3000) },
            ],
        },
        {
            ms: 10_000,
            items: [
                { bytes: videoFrame(0, 30_000) },
                { bytes: videoFrame(40, 30_000, trap ? [0xa0, 0x20] : []) },
                ...SUB_TRACKS.map(track => ({ bytes: subtitle(track, 10_000, 2000, `La que faltaba, pista ${track}`), cue: { track, ms: 12_000, duration: 1500 } })),
                { bytes: videoFrame(80, 20_000) },
                ...SUB_TRACKS.map(track => ({ bytes: subtitle(track, 10_000, 4000, `La de después, pista ${track}`), cue: { track, ms: 14_000, duration: 1500 } })),
                // Enough video after them that the false BlockGroup (about 41 KB) ends inside the file.
                { bytes: videoFrame(120, 60_000) },
            ],
        },
    ]

    // Cues need the clusters' positions, which need the size of the header before them:
    // the Cues go after the clusters, and a SeekHead with fixed-size positions points at them.
    const seekEntry = (id: number, position: number) => el(0x4dbb, [...el(0x53ab, idBytes(id)), ...el(0x53ac, sizeBytes(position, 4).map((byte, i) => i === 0 ? byte & 0x0f : byte))])
    const seekHead = (cuesPosition: number) => el(0x114d9b74, [...seekEntry(0x1549a966, 0), ...seekEntry(0x1654ae6b, 0), ...seekEntry(0x1c53bb6b, cuesPosition)])
    const headSize = seekHead(0).length + info.length + tracks.length
    const body: number[] = []
    const cuePoints: number[] = []
    for (const cluster of clusters) {
        const clusterPosition = headSize + body.length
        const data: number[] = uint(0xe7, cluster.ms)
        for (const item of cluster.items) {
            if (item.cue) {
                cuePoints.push(...el(0xbb, [...uint(0xb3, item.cue.ms), ...el(0xb7, [
                    ...uint(0xf7, item.cue.track), ...uint(0xf1, clusterPosition), ...uint(0xf0, data.length), ...uint(0xb2, item.cue.duration),
                ])]))
            }
            for (const byte of item.bytes) data.push(byte)
        }
        for (const byte of el(0x1f43b675, data, 3)) body.push(byte)
    }
    const cuesPosition = headSize + body.length
    // The SeekHead's real positions: Info and Tracks right after it.
    const head = seekHead(cuesPosition)
    const fixedHead = el(0x114d9b74, [...seekEntry(0x1549a966, head.length), ...seekEntry(0x1654ae6b, head.length + info.length), ...seekEntry(0x1c53bb6b, cuesPosition)])
    assert.equal(fixedHead.length, head.length)
    const segmentData = [...fixedHead, ...info, ...tracks, ...body, ...el(0x1c53bb6b, cuePoints)]
    return { bytes: new Uint8Array([...ebmlHeader, ...el(0x18538067, segmentData, 8)]), lines }
}

function memoryReader(bytes: Uint8Array) {
    const calls: Array<[number, number]> = []
    const reader: RangeReader & { calls: typeof calls } = {
        calls,
        read: async (start, length) => {
            // A reader stuck on one block would never finish: fail instead.
            if (calls.length >= 200) throw new Error("Too many reads")
            calls.push([start, length])
            return bytes.subarray(start, Math.min(bytes.length, start + length))
        },
        size: () => bytes.length,
    }
    return reader
}

/** Plays the file from 0 s to the end, one second at a time, like the TV does. */
async function play(file: Built, readable = file.bytes, editIndex?: (index: MkvIndex) => void) {
    const index = await readMkvIndex(memoryReader(file.bytes))
    editIndex?.(index)
    const reader = memoryReader(readable)
    const lines: MpvStreamedSubtitleLine[] = []
    // Small merges, so the read of cluster 2's lines starts past the cluster's header (as with real, larger clusters).
    const extractor = createSubtitleExtractor({
        reader, index, strategy: "cues", mergeGapBytes: 4096, foregroundSec: 3, backgroundGapMs: 0, sleep: async () => {}, isFatal: () => true,
        onLines: received => lines.push(...received),
    })
    extractor.seek(0)
    await extractor.idle()
    for (let second = 1; second <= 20; second++) {
        extractor.update(second)
        await extractor.idle()
    }
    return { lines, stats: extractor.stats(), reader }
}

for (const trap of [false, true]) {
    test(`every indexed subtitle line is read${trap ? " when a video frame ends like a BlockGroup header" : ""}`, async () => {
        const file = buildFile({ trap })
        const { lines, stats, reader } = await play(file)
        // The read that found cluster 2's first lines did not include the cluster's header.
        const clusterReads = reader.calls.filter(([start]) => start > 60_000)
        assert.ok(clusterReads.length > 0)
        const got = new Set(lines.map(line => `${line.trackNumber}|${Math.round(line.start * 1000)}|${line.text}`))
        const missing = file.lines.filter(line => !got.has(`${line.track}|${line.ms}|${line.text}`))
        assert.deepEqual(missing, [], `lines missing: ${missing.map(line => `track ${line.track} at ${line.ms} ms`).join(", ")}; errors: ${stats.errors.join("; ")}`)
        assert.equal(lines.length, file.lines.length)
        assert.equal(stats.stopped, false, stats.errors.join("; "))
        assert.equal(stats.dropped, 0)
        assert.equal(stats.done, stats.total)
        for (const line of lines) assert.ok(Math.abs(line.end - line.start - 1.5) < 0.001)
    })
}

test("a block cut by the end of the file is given up on, not read forever", async () => {
    const file = buildFile({ trap: false })
    const last = file.lines[file.lines.length - 1]
    const at = Buffer.from(file.bytes).indexOf(Buffer.from(last.text))
    assert.ok(at > 0)
    // The Cues were read from the whole file; the subtitle reads see it end inside the last line.
    const { lines, stats } = await play(file, file.bytes.subarray(0, at + 4))
    assert.equal(stats.stopped, false, stats.errors.join("; "))
    assert.equal(lines.length, file.lines.length - 1)
    assert.ok(!lines.some(line => line.text === last.text))
    assert.equal(stats.dropped, 1)
    assert.equal(stats.done, stats.total)
})

test("a cue that points at no block reads the cluster's header before giving up", async () => {
    const file = buildFile({ trap: false })
    let clusterPosition = 0
    const { lines, stats, reader } = await play(file, file.bytes, (index) => {
        const real = index.cues.find(cue => cue.time === 12_000)!
        clusterPosition = real.clusterPosition
        // Inside the video before the lines: nothing there reads as a block of track 2.
        index.cues.push({ ...real, time: 11_000, relativePosition: 20_000 })
    })
    assert.equal(lines.length, file.lines.length)
    assert.equal(stats.dropped, 1)
    assert.ok(reader.calls.some(([start, length]) => start === clusterPosition && length <= 12), "the cluster's header was read")
})
