/**
 * Garceslab Anime: replacing a streamed subtitle line by its id (a
 * translation replaces the dimmed original shown while it was translated).
 * Free of the DOM so it can be unit tested (tests/subtitle-translation.test.ts).
 */

/** What a streamed line with an id added to its track: its text cue and its ASS packet. */
export type StreamedLineParts<Cue, Chunk> = { key: string; cue: Cue | null; chunk: Chunk | null }

/**
 * Takes the replaced line's cue and ASS packet out of its track. Returns
 * where the packet was (-1 when it wasn't there), so the caller can tell
 * whether libass already has it.
 */
export function dropReplacedLine<Cue, Chunk>(cues: Cue[], chunks: Chunk[] | undefined, replaced: StreamedLineParts<Cue, Chunk>): number {
    if (replaced.cue) {
        const at = cues.indexOf(replaced.cue)
        if (at >= 0) cues.splice(at, 1)
    }
    if (!replaced.chunk || !chunks) return -1
    const at = chunks.indexOf(replaced.chunk)
    if (at >= 0) chunks.splice(at, 1)
    return at
}
