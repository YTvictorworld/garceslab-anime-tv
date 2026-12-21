import assert from "node:assert/strict"
import test from "node:test"
import { type ChapterKind, chapterSegments, classifyChapterName } from "../src/features/player/domain/chapter-types.ts"

const CASES: [string, ChapterKind | null][] = [
    // Openings
    ["Opening", "op"], ["opening", "op"], ["Intro", "op"], ["INTRO", "op"], ["OP", "op"], ["OP1", "op"],
    ["OP 2", "op"], ["Op.1", "op"], ["Opening 1", "op"], ["Opening Song", "op"], ["Opening Theme", "op"],
    ["Opening (Song)", "op"], ["Opening - Title", "op"], ["OP Song", "op"], ["Opening Credits", "op"],
    ["Apertura", "op"], ["Abertura", "op"], ["Vorspann", "op"], ["Générique de début", "op"],
    ["オープニング", "op"], ["[オープニング]", "op"], ["Opening Part 2", "op"],
    // Endings
    ["Ending", "ed"], ["Outro", "ed"], ["ED", "ed"], ["ED1", "ed"], ["ED 2", "ed"], ["Ending Song", "ed"],
    ["Ending Theme", "ed"], ["Credits", "ed"], ["Staff Credits", "ed"], ["End Credits", "ed"],
    ["Credits Roll", "ed"], ["Créditos", "ed"], ["Creditos", "ed"], ["Tema de cierre", "ed"],
    ["Encerramento", "ed"], ["Abspann", "ed"], ["Générique de fin", "ed"], ["エンディング", "ed"],
    // Previews
    ["Preview", "preview"], ["Next Episode Preview", "preview"], ["Episode Preview", "preview"],
    ["Next Episode", "preview"], ["Next Time", "preview"], ["Avance", "preview"], ["Adelanto", "preview"],
    ["Vorschau", "preview"], ["次回予告", "preview"], ["予告", "preview"],
    // Depends on where it is
    ["Générique", "oped"],
    // Content, never an opening or an ending
    ["Part A", null], ["Part B", null], ["Avant", null], ["Avant Title", null], ["Recap", null],
    ["Previously On", null], ["Prologue", null], ["Prologue (Intro)", null], ["Epilogue", null],
    ["Episode", null], ["Main", null], ["Chapter 1", null], ["Chapter 05", null], ["Introduction", null],
    ["Edward's Story", null], ["Operation Meteor", null], ["Cold Open", null], ["アバン", null],
    ["Eyecatch", null], ["", null],
]

for (const [name, kind] of CASES) {
    test(`chapter "${name}" is ${kind ?? "content"}`, () => {
        assert.equal(classifyChapterName(name), kind)
    })
}

test("missing names are content", () => {
    assert.equal(classifyChapterName(undefined), null)
    assert.equal(classifyChapterName(null), null)
})

test("segments: each lasts until the next chapter, the last until the end", () => {
    const segments = chapterSegments([
        { start: 1290, title: "Outro" },
        { start: 0, title: "Avant" },
        { start: 95, title: "Intro" },
        { start: 185, title: "Part A" },
        { start: 1385, title: "Preview" },
    ], 1420)
    assert.deepEqual(segments.op, { startTime: 95, endTime: 185 })
    assert.deepEqual(segments.ed, { startTime: 1290, endTime: 1385 })
    assert.deepEqual(segments.preview, { startTime: 1385, endTime: 1420 })
})

test("segments: the first of a kind wins, and an ambiguous name goes by position", () => {
    const segments = chapterSegments([
        { start: 0, title: "Générique" },
        { start: 90, title: "Épisode" },
        { start: 1300, title: "Générique" },
        { start: 1390, title: "Ending 2" },
    ], 1420)
    assert.deepEqual(segments.op, { startTime: 0, endTime: 90 })
    assert.deepEqual(segments.ed, { startTime: 1300, endTime: 1390 })
})

test("segments: nothing without chapters or a duration", () => {
    const empty = { op: null, ed: null, preview: null }
    assert.deepEqual(chapterSegments([], 1420), empty)
    assert.deepEqual(chapterSegments(undefined, 1420), empty)
    assert.deepEqual(chapterSegments([{ start: 0, title: "Intro" }], 0), empty)
})
