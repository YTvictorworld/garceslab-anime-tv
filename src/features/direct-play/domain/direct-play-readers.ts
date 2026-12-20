/**
 * The two ways direct play reads the MKV from the CDN (issue #53):
 * - `startup`, for the header (Tracks, Cues), before the <video> has the
 *   link: no pacing, as nothing streams from the CDN yet and every pause
 *   would delay the first frame; reads go out in parallel, each still
 *   retried on 429/503;
 * - `reader`, for subtitles and fonts: paced (one request at a time,
 *   `minGapMs` apart, backing off on 429/503), and held until `firstFrame`
 *   opens, so nothing competes with the <video>'s first reads.
 * Kept free of React Native (and of `@/` imports) so the tests load it.
 */
import type { RangeReader } from "./mkv/mkv-demux.ts"
import { chunkedReader, createPacedReader, type PacedReaderStats } from "./mkv/range-reader.ts"

/** Opens once; `wait` resolves from then on. */
export type Gate = { wait: Promise<void>; isOpen: () => boolean; open: () => void }

export function createGate(): Gate {
    let resolve: () => void = () => {}
    let opened = false
    const wait = new Promise<void>((done) => {
        resolve = done
    })
    return {
        wait,
        isOpen: () => opened,
        open: () => {
            opened = true
            resolve()
        },
    }
}

export type DirectPlayReadersOptions = {
    /** Least time between two subtitle or font requests. */
    minGapMs: number
    /** The largest call `source` takes right now (the relay service's limit), or null for any size. */
    maxCallBytes?: () => number | null
    onStats?: (stats: PacedReaderStats) => void
    /** For tests: the pauses of the paced reader. */
    sleep?: (ms: number) => Promise<void>
}

export function createDirectPlayReaders(source: RangeReader, options: DirectPlayReadersOptions) {
    const firstFrame = createGate()
    const maxCall = options.maxCallBytes ?? (() => null)
    const sized = (reader: RangeReader): RangeReader => ({
        read: (start, length) => {
            const max = maxCall()
            return (max === null ? reader : chunkedReader(reader, max)).read(start, length)
        },
        size: reader.size,
    })

    const paced = createPacedReader(source, { minGapMs: options.minGapMs, onStats: options.onStats, sleep: options.sleep })
    const pacedSized = sized(paced)
    const reader: RangeReader = {
        read: async (start, length) => {
            await firstFrame.wait
            return pacedSized.read(start, length)
        },
        size: paced.size,
    }

    // Each header read has its own retrying queue: no gap, none waits for another.
    const startup = sized({
        read: (start, length) => createPacedReader(source, { minGapMs: 0, sleep: options.sleep }).read(start, length),
        size: source.size,
    })

    return { startup, reader, firstFrame }
}
