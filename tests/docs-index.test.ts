import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { beginMarker, endMarker, parseHeader, renderTable, replaceTables, run } from "../tools/docs-index.mjs"

// The tables of docs/README.md, generated from the two-line header of each page in
// docs/<topic>/<page>.md (docs/README.md, "Adding or moving a page"), and the --check mode CI runs.

const page = (title: string, summary: string) => `# ${title}\n<!-- summary: ${summary} -->\n\nText.\n`
const markers = (...topics: string[]) => topics.map(t => `${beginMarker(t)}\n${endMarker(t)}\n`).join("\n")
const README = `# Docs\n\nIntro.\n\n## Features\n\n${markers("features")}\n## Releases\n\n${markers("releases")}\nOutside.\n`

function repo(files: Record<string, string>, readme = README) {
    const root = mkdtempSync(path.join(tmpdir(), "docs-index-"))
    mkdirSync(path.join(root, "docs"))
    writeFileSync(path.join(root, "docs/README.md"), readme)
    for (const [rel, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
        writeFileSync(path.join(root, rel), text)
    }
    return root
}

function runIn(root: string, check: boolean) {
    const errors: string[] = []
    const code = run(root, { check, log: () => {}, error: (message: string) => errors.push(message) })
    return { code, errors }
}

const VALID = {
    "docs/features/seasons.md": page("Seasons on the anime page", "The seasons row"),
    "docs/features/audio-tracks.md": page("Audio: which track starts", "Which audio track starts"),
    "docs/releases/releasing.md": page("Releasing", "Versions and releases"),
    "docs/images/tv-home.webp": "x",
}

test("a page's header gives its title and summary; both lines are required", () => {
    assert.deepEqual(parseHeader(page("Profiles on the TV", "Who's watching?"), "docs/a/b.md"),
        { title: "Profiles on the TV", summary: "Who's watching?", problems: [] })
    assert.deepEqual(parseHeader(page("T", "S").replace(/\n/g, "\r\n"), "docs/a/b.md").problems, [])
    assert.match(parseHeader("Title\n<!-- summary: s -->\n", "docs/a/b.md").problems.join(), /first line must be the title/)
    assert.match(parseHeader("#  \n<!-- summary: s -->\n", "docs/a/b.md").problems.join(), /first line must be the title/)
    assert.match(parseHeader("# T\n\n<!-- summary: s -->\n", "docs/a/b.md").problems.join(), /second line must be the summary/)
    assert.match(parseHeader("# T\n<!-- summary:  -->\n", "docs/a/b.md").problems.join(), /second line must be the summary/)
    assert.match(parseHeader("# T\n", "docs/a/b.md").problems.join(), /second line must be the summary/)
})

test("a table lists one topic's pages A-Z by file name and escapes | and brackets", () => {
    const pages = [
        { topic: "features", file: "seasons.md", title: "Seasons", summary: "Row" },
        { topic: "features", file: "audio-tracks.md", title: "Audio [beta]", summary: "a | b" },
        { topic: "releases", file: "releasing.md", title: "Releasing", summary: "R" },
        // "-" sorts before ".", as in the server's tables.
        { topic: "features", file: "profiles.md", title: "Profiles", summary: "P" },
        { topic: "features", file: "profiles-extra.md", title: "Extra", summary: "E" },
    ]
    assert.deepEqual(renderTable("features", pages), [
        "| Page | What it covers |",
        "|---|---|",
        "| [Audio \\[beta\\]](features/audio-tracks.md) | a \\| b |",
        "| [Extra](features/profiles-extra.md) | E |",
        "| [Profiles](features/profiles.md) | P |",
        "| [Seasons](features/seasons.md) | Row |",
    ])
})

test("only the text between each topic's markers is replaced", () => {
    const pages = [{ topic: "features", file: "a.md", title: "A", summary: "S" }, { topic: "releases", file: "r.md", title: "R", summary: "T" }]
    const { document, problems } = replaceTables(README, ["features", "releases"], pages)
    assert.deepEqual(problems, [])
    assert.equal(document, [
        "# Docs", "", "Intro.", "", "## Features", "",
        beginMarker("features"), "", "| Page | What it covers |", "|---|---|", "| [A](features/a.md) | S |", "", endMarker("features"),
        "", "## Releases", "",
        beginMarker("releases"), "", "| Page | What it covers |", "|---|---|", "| [R](releases/r.md) | T |", "", endMarker("releases"), "",
        "Outside.", "",
    ].join("\n"))
    assert.equal(replaceTables(document, ["features", "releases"], pages).document, document)
})

test("each topic folder needs exactly one pair of markers, in order", () => {
    const missing = replaceTables(markers("features"), ["features", "releases"], [])
    assert.match(missing.problems.join(), /needs exactly one "<!-- BEGIN GENERATED INDEX: releases -->"/)
    const twice = replaceTables(markers("features", "features"), ["features"], [])
    assert.match(twice.problems.join(), /needs exactly one/)
    const reversed = replaceTables(`${endMarker("features")}\n${beginMarker("features")}\n`, ["features"], [])
    assert.match(reversed.problems.join(), /must come before its END line/)
    const orphan = replaceTables(markers("features", "gone"), ["features"], [])
    assert.match(orphan.problems.join(), /markers for "gone", but there is no topic folder docs\/gone\//)
})

test("--check passes on fresh tables and fails on stale ones", () => {
    const root = repo(VALID)
    try {
        assert.equal(runIn(root, true).code, 1, "stale before the first run")
        assert.deepEqual(runIn(root, false), { code: 0, errors: [] })
        const readme = readFileSync(path.join(root, "docs/README.md"), "utf8")
        assert.match(readme, /\| \[Audio: which track starts\]\(features\/audio-tracks\.md\) \| Which audio track starts \|\n\| \[Seasons/)
        assert.match(readme, /^Intro\.$/m)
        assert.match(readme, /^Outside\.$/m)
        assert.deepEqual(runIn(root, true), { code: 0, errors: [] })

        // A new page, a new summary or a moved page makes the tables stale.
        writeFileSync(path.join(root, "docs/features/subtitles.md"), page("Subtitles", "Which subtitle track starts"))
        const stale = runIn(root, true)
        assert.equal(stale.code, 1)
        assert.match(stale.errors.join(), /stale: run `npm run docs:index`/)
        runIn(root, false)
        writeFileSync(path.join(root, "docs/features/subtitles.md"), page("Subtitles", "Something else"))
        assert.equal(runIn(root, true).code, 1)
        runIn(root, false)
        rmSync(path.join(root, "docs/features/subtitles.md"))
        writeFileSync(path.join(root, "docs/releases/subtitles.md"), page("Subtitles", "Something else"))
        assert.equal(runIn(root, true).code, 1)

        // Windows line endings are not "stale".
        runIn(root, false)
        const lf = readFileSync(path.join(root, "docs/README.md"), "utf8")
        writeFileSync(path.join(root, "docs/README.md"), lf.replace(/\n/g, "\r\n"))
        assert.deepEqual(runIn(root, true), { code: 0, errors: [] })
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test("--check fails on a page without a header or outside a topic folder", () => {
    const cases: Array<[Record<string, string>, RegExp, string?]> = [
        [{ "docs/features/seasons.md": "# Seasons\n\nText.\n" }, /docs\/features\/seasons\.md: the second line must be the summary/],
        [{ "docs/features/seasons.md": "Seasons\n<!-- summary: s -->\n" }, /docs\/features\/seasons\.md: the first line must be the title/],
        [{ "docs/seasons.md": page("S", "s") }, /docs\/seasons\.md: a page must sit in a topic folder/],
        [{ "docs/features/deep/seasons.md": page("S", "s") }, /folders go one level deep only/],
        [{ "docs/features/Seasons Row.md": page("S", "s") }, /only pages go in a topic folder/],
        [{ "docs/features/shot.webp": "x" }, /only pages go in a topic folder/],
        [{ "docs/Features/seasons.md": page("S", "s") }, /topic folder names use a-z/],
        [{ "docs/notes/.gitkeep": "" }, /docs\/notes\/: empty topic folder/],
        [{ "docs/notes/a.md": page("A", "a") }, /needs exactly one "<!-- BEGIN GENERATED INDEX: notes -->"/],
        [{}, /markers for "gone", but there is no topic folder/, `${README}\n${markers("gone")}`],
    ]
    for (const [files, expected, readme] of cases) {
        const root = repo({ ...VALID, ...files }, readme)
        try {
            runIn(root, false)
            const result = runIn(root, true)
            assert.equal(result.code, 1, String(expected))
            assert.match(result.errors.join("\n"), expected)
        } finally {
            rmSync(root, { recursive: true, force: true })
        }
    }
    // Hidden files and docs/images/ are not pages.
    const quiet = repo({ ...VALID, "docs/.DS_Store": "x", "docs/features/.DS_Store": "x", "docs/images/sub/a.png": "x" })
    try {
        assert.equal(runIn(quiet, false).code, 0)
        assert.deepEqual(runIn(quiet, true), { code: 0, errors: [] })
    } finally {
        rmSync(quiet, { recursive: true, force: true })
    }
})

test("the repository's own docs index is up to date", () => {
    const root = path.resolve(import.meta.dirname, "..")
    assert.deepEqual(runIn(root, true), { code: 0, errors: [] })
})
