/**
 * Garceslab Anime: what an episode's chapter is from its name, for the Skip
 * intro / Skip ending buttons and the "Up next" card. Release groups name the
 * same chapter many ways ("Intro", "OP1", "Opening Song", "Staff Credits",
 * "Next Episode Preview", "Créditos", "エンディング"...), so names are
 * normalised (case, accents, punctuation) and matched against a small table
 * of whole-word patterns. Content chapters (Part A/B, Avant, Recap,
 * Prologue, Epilogue) are never an opening or an ending. Pure, so tests load
 * it directly.
 */

/** "oped": a name that means the opening or the ending depending on where it is (French "Générique"). */
export type ChapterKind = "op" | "ed" | "preview" | "oped"

/** `start`: the name must start with the words (content names such as "Part A"). */
type Rule = { kind: ChapterKind | null; words: string[]; start?: boolean }

/**
 * Checked in order; the first match wins. Each entry is a regular expression
 * matched as whole words on the normalised name (lower case, no accents,
 * punctuation as spaces). Japanese names have no spaces, so they match anywhere.
 */
const RULES: Rule[] = [
    // Content, never skipped (null), when the name starts with it ("Opening Part 2" is
    // still the opening). "Previously on" is a recap, not a preview.
    { kind: null, start: true, words: ["part [a-z0-9]", "avant( title)?", "cold open", "recap", "previously( on)?", "prologue", "epilogue", "resumen", "resume"] },
    { kind: "preview", words: ["(next )?(episode )?preview", "next episode", "next time", "avance", "adelanto", "vorschau", "previa", "apercu", "prochain episode"] },
    // Before the ending: "Opening Credits" is the opening.
    { kind: "op", words: ["intro", "opening( song| theme)?( \\d+)?", "op ?\\d*", "op song", "apertura", "abertura", "vorspann", "generique (de )?(debut|ouverture)"] },
    { kind: "ed", words: ["outro", "ending( song| theme)?( \\d+)?", "ed ?\\d*", "ed song", "end credits", "(staff )?credits?( roll)?", "creditos", "cierre", "encerramento", "abspann", "generique (de )?fin"] },
    { kind: "oped", words: ["generique"] },
]

const JAPANESE: { kind: ChapterKind | null; pattern: RegExp }[] = [
    { kind: null, pattern: /アバン|あらすじ|前回/ },
    { kind: "preview", pattern: /予告/ },
    { kind: "op", pattern: /オープニング/ },
    { kind: "ed", pattern: /エンディング|スタッフ/ },
]

const COMPILED = RULES.map(rule => ({
    kind: rule.kind,
    pattern: new RegExp(`${rule.start ? "^" : "(?:^| )"}(?:${rule.words.join("|")})(?: |$)`),
}))

/** Lower case, Latin accents removed, punctuation and separators as single spaces. */
export function normalizeChapterName(name: string): string {
    return name
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[\s\-_.,:;|/\\()[\]{}<>"'`~!?#*+&=]+/g, " ")
        .trim()
}

export function classifyChapterName(name: string | null | undefined): ChapterKind | null {
    if (!name) return null
    const normalized = normalizeChapterName(name)
    if (!normalized) return null
    for (const rule of JAPANESE) {
        if (rule.pattern.test(normalized)) return rule.kind
    }
    for (const rule of COMPILED) {
        if (rule.pattern.test(normalized)) return rule.kind
    }
    return null
}

export type ChapterLike = { start: number; title?: string | null }
export type ChapterInterval = { startTime: number; endTime: number }

export type ChapterSegments = {
    op: ChapterInterval | null
    ed: ChapterInterval | null
    /** The next-episode preview: where the episode's content ends when there's no ED. */
    preview: ChapterInterval | null
}

/**
 * The first opening, ending and preview among the chapters; each lasts until
 * the next chapter starts (the last one until the end). An ambiguous name
 * counts as the opening in the first half and the ending in the second.
 */
export function chapterSegments(chapters: readonly ChapterLike[] | null | undefined, duration: number): ChapterSegments {
    const segments: ChapterSegments = { op: null, ed: null, preview: null }
    if (!chapters || chapters.length === 0 || !(duration > 0)) return segments

    const sorted = [...chapters]
        .filter(c => Number.isFinite(c.start))
        .sort((a, b) => a.start - b.start)
    for (let i = 0; i < sorted.length; i++) {
        const chapter = sorted[i]
        let kind = classifyChapterName(chapter.title)
        if (kind === "oped") kind = chapter.start < duration / 2 ? "op" : "ed"
        if (!kind || segments[kind]) continue
        const nextStart = i < sorted.length - 1 ? sorted[i + 1].start : duration
        segments[kind] = { startTime: chapter.start, endTime: Math.max(chapter.start, nextStart) }
    }
    return segments
}
