import assert from "node:assert/strict"
import { open } from "node:fs/promises"
import test from "node:test"
import { children, dataOf, ID, readElementHeader, readInt16, readUint, readVint } from "../src/features/direct-play/domain/mkv/ebml.ts"
import { isTextSubtitle, type MkvCue, readMkvIndex, type RangeReader } from "../src/features/direct-play/domain/mkv/mkv-demux.ts"
import { createSubtitleExtractor } from "../src/features/direct-play/domain/mkv/subtitle-extractor.ts"

/*
 * Optional check against a real file on this machine (never in CI, never
 * committed): every subtitle block in its clusters must come out of direct
 * play's Cues reader, played from the start the way the TV does.
 *
 *   MKV_SUBTITLE_CHECK_FILE=/path/to/file.mkv npm test
 *
 * The file can be a prefix of a release (an HTTP range of its first bytes):
 * when its Cues are past the end, they are rebuilt from the clusters the way
 * mkvmerge writes them (one entry per subtitle block).
 */
const FILE = process.env.MKV_SUBTITLE_CHECK_FILE

test("a local MKV's subtitle blocks are all read through the Cues", { skip: !FILE && "set MKV_SUBTITLE_CHECK_FILE to run it" }, async () => {
    const handle = await open(FILE!, "r")
    try {
        const size = (await handle.stat()).size
        const reader: RangeReader = {
            size: () => size,
            read: async (start, length) => {
                const bytes = new Uint8Array(Math.max(0, Math.min(length, size - start)))
                await handle.read(bytes, 0, bytes.length, start)
                return bytes
            },
        }
        const index = await readMkvIndex(reader)
        const textTracks = new Set(index.tracks.filter(track => track.kind === "subtitle" && isTextSubtitle(track)).map(track => track.number))
        assert.ok(index.firstClusterPosition !== null, "no cluster found")

        // Every subtitle block of the complete clusters, read directly.
        const blocks: MkvCue[] = []
        let at = index.firstClusterPosition!
        let lastTime = 0
        while (at < size) {
            const head = { offset: at, bytes: await reader.read(at, 16) }
            const header = readElementHeader(head, at)
            if (!header || header.size === null || header.dataStart + header.size > size) break
            const end = header.dataStart + header.size
            if (header.id === ID.Cluster) {
                const window = { offset: at, bytes: await reader.read(at, end - at) }
                let clusterTime = 0
                for (const child of children(window, header)) {
                    if (child.id === ID.Timestamp) clusterTime = readUint(dataOf(window, child))
                    if (child.id !== ID.SimpleBlock && child.id !== ID.BlockGroup) continue
                    let block: Uint8Array | null = child.id === ID.SimpleBlock ? dataOf(window, child) : null
                    let duration: number | undefined
                    if (child.id === ID.BlockGroup) {
                        for (const item of children(window, child)) {
                            if (item.id === ID.Block) block = dataOf(window, item)
                            if (item.id === ID.BlockDuration) duration = readUint(dataOf(window, item))
                        }
                    }
                    if (!block) continue
                    const track = readVint(block, 0)
                    if (!textTracks.has(track.value)) continue
                    blocks.push({
                        time: clusterTime + readInt16(block, track.length),
                        track: track.value,
                        clusterPosition: header.start,
                        relativePosition: child.start - header.dataStart,
                        duration,
                    })
                }
                lastTime = clusterTime
            }
            at = end
        }
        assert.ok(blocks.length > 0, "no subtitle blocks in the file")
        if (!index.cues.some(cue => textTracks.has(cue.track))) {
            index.hasCues = true
            index.cues = blocks
        }

        const scale = index.timestampScale / 1e9
        const endSec = lastTime * scale
        const got = new Set<string>()
        let playhead = 0
        const extractor = createSubtitleExtractor({
            reader, index, strategy: "cues", backgroundGapMs: 0, sleep: async () => {},
            onLines: lines => lines.forEach(line => got.add(`${line.trackNumber}|${Math.round(line.start / scale)}`)),
        })
        extractor.seek(0)
        await extractor.idle()
        while (playhead < endSec) {
            playhead += 1
            extractor.update(playhead)
            await extractor.idle()
        }
        const missing = blocks.filter(block => block.time < lastTime && !got.has(`${block.track}|${block.time}`))
        const perTrack = new Map<number, number>()
        for (const block of missing) perTrack.set(block.track, (perTrack.get(block.track) ?? 0) + 1)
        const stats = extractor.stats()
        console.log(`subtitle blocks: ${blocks.length}, missing: ${missing.length}, dropped: ${stats.dropped}, reads: ${stats.requests}`)
        assert.equal(missing.length, 0, `missing per track: ${[...perTrack].map(([track, count]) => `#${track}: ${count}`).join(", ")}; at ${missing.slice(0, 20).map(block => `#${block.track} ${(block.time * scale).toFixed(2)} s`).join(", ")}`)
        assert.equal(stats.dropped, 0, stats.errors.join("; "))
    } finally {
        await handle.close()
    }
})
