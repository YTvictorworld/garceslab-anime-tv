import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { BEGIN, END, parseEntry, prNumber, renderIndex, replaceIndex, run } from "../tools/modifications-index.mjs"

// The index of MODIFICATIONS.md, generated from modifications/<topic>/<YYYY-MM>-<slug>.md
// (modifications/README.md), and its --check mode run by CI.

const entry = (title: string, date = "2026-11", files = "`src/a.ts`") =>
    `# ${title}\n\nDate: ${date}\nFiles: ${files}\n\n## ${date} (x)\n\n- text\n`

const DOC = `# Modifications\n\nIntro.\n\n## Changes\n\n${BEGIN}\n${END}\n\n## GPL-3.0 compliance checklist\n\n- [x] ok\n`

function repo(files: Record<string, string>, doc = DOC) {
    const root = mkdtempSync(path.join(tmpdir(), "modifications-"))
    writeFileSync(path.join(root, "MODIFICATIONS.md"), doc)
    mkdirSync(path.join(root, "modifications"))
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

test("an entry's header gives its title and date; Date and Files are required", () => {
    assert.deepEqual(parseEntry(entry("Seasons row (#49)"), "modifications/a/2026-11-x.md"),
        { title: "Seasons row (#49)", date: "2026-11", problems: [] })
    assert.match(parseEntry("# T\n\nFiles: `a`\n\n## 2026-11 (x)\n", "m/a/2026-11-x.md").problems.join(), /missing "Date: YYYY-MM"/)
    assert.match(parseEntry("# T\n\nDate: 2026-11\n\n## 2026-11 (x)\n", "m/a/2026-11-x.md").problems.join(), /missing "Files:"/)
    assert.match(parseEntry("# T\n\nDate: 2026-11\nFiles:\n\n## 2026-11 (x)\n", "m/a/2026-11-x.md").problems.join(), /"Files:" line is empty/)
    assert.match(parseEntry("# T\n\nDate: Nov 2026\nFiles: `a`\n", "m/a/2026-11-x.md").problems.join(), /must be "Date: YYYY-MM"/)
    assert.match(parseEntry("No title\nDate: 2026-11\nFiles: `a`\n", "m/a/2026-11-x.md").problems.join(), /first line must be the title/)
    assert.match(parseEntry(entry("T", "2026-12"), "m/a/2026-11-x.md").problems.join(), /says 2026-12/)
    // Only the header counts: a "Date:" line in the original text doesn't.
    assert.match(parseEntry("# T\nFiles: `a`\n\n## 2026-11 (x)\nDate: 2026-11\n", "m/a/2026-11-x.md").problems.join(), /missing "Date/)
    // Windows line endings are fine.
    assert.deepEqual(parseEntry(entry("T").replace(/\n/g, "\r\n"), "m/a/2026-11-x.md").problems, [])
})

test("the index groups by topic (A-Z), newest month first, then the higher PR number", () => {
    const e = (topic: string, file: string, title: string, date: string) => ({ topic, file, title, date, path: `modifications/${topic}/${file}` })
    assert.equal(prNumber("Seasons row (#49)"), 49)
    assert.equal(prNumber("Base (phase 0)"), 0)
    assert.equal(renderIndex([
        e("player", "2026-11-b.md", "B (#42)", "2026-11"),
        e("home", "2026-11-c.md", "C [beta] (#9)", "2026-11"),
        e("player", "2026-12-a.md", "A (#59)", "2026-12"),
        e("player", "2026-11-d.md", "D, no PR", "2026-11"),
        e("player", "2026-11-e.md", "E (#55)", "2026-11"),
    ]), [
        "### home", "",
        "- 2026-11 · [C \\[beta\\] (#9)](modifications/home/2026-11-c.md)", "",
        "### player", "",
        "- 2026-12 · [A (#59)](modifications/player/2026-12-a.md)",
        "- 2026-11 · [E (#55)](modifications/player/2026-11-e.md)",
        "- 2026-11 · [B (#42)](modifications/player/2026-11-b.md)",
        "- 2026-11 · [D, no PR](modifications/player/2026-11-d.md)", "",
    ].join("\n"))
})

test("only the text between the markers is replaced", () => {
    const out = replaceIndex(DOC, "### a\n\n- x\n")
    assert.ok(out.startsWith("# Modifications\n\nIntro.\n\n## Changes\n\n"))
    assert.ok(out.endsWith(`${END}\n\n## GPL-3.0 compliance checklist\n\n- [x] ok\n`))
    assert.equal(replaceIndex(out, "### a\n\n- x\n"), out)
    assert.throws(() => replaceIndex("# no markers\n", ""), /exactly one/)
    assert.throws(() => replaceIndex(`${END}\n${BEGIN}\n`, ""), /exactly one/)
    assert.throws(() => replaceIndex(`${BEGIN}\n${END}\n${BEGIN}\n${END}\n`, ""), /exactly one/)
})

test("--check passes on a fresh index and fails on a stale one", () => {
    const root = repo({ "modifications/player/2026-11-a.md": entry("A (#1)"), "modifications/README.md": "# readme\n" })
    try {
        assert.equal(runIn(root, true).code, 1, "stale before the first run")
        assert.equal(runIn(root, false).code, 0)
        assert.match(readFileSync(path.join(root, "MODIFICATIONS.md"), "utf8"), /- 2026-11 · \[A \(#1\)\]\(modifications\/player\/2026-11-a\.md\)/)
        assert.deepEqual(runIn(root, true), { code: 0, errors: [] })

        writeFileSync(path.join(root, "modifications/player/2026-12-b.md"), entry("B (#2)", "2026-12"))
        const stale = runIn(root, true)
        assert.equal(stale.code, 1)
        assert.match(stale.errors.join(), /stale/)

        // A retitled entry makes it stale too.
        runIn(root, false)
        writeFileSync(path.join(root, "modifications/player/2026-12-b.md"), entry("B renamed (#2)", "2026-12"))
        assert.equal(runIn(root, true).code, 1)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test("--check fails on a missing Date, a file outside a topic folder or a bad name", () => {
    const cases: Array<[Record<string, string>, RegExp]> = [
        [{ "modifications/player/2026-11-a.md": "# A\n\nFiles: `a`\n\n## 2026-11 (a)\n" }, /missing "Date: YYYY-MM"/],
        [{ "modifications/player/2026-11-a.md": "# A\n\nDate: 2026-11\n\n## 2026-11 (a)\n" }, /missing "Files:"/],
        [{ "modifications/2026-11-a.md": entry("A") }, /outside a topic folder/],
        [{ "modifications/player/deep/2026-11-a.md": entry("A") }, /no folders inside a topic folder/],
        [{ "modifications/player/Seasons Row.md": entry("A") }, /name it <YYYY-MM>-<slug>\.md/],
        [{ "modifications/Player/2026-11-a.md": entry("A") }, /topic folder names/],
        [{ "modifications/player/2026-11-a.txt": "x" }, /not a \.md file/],
    ]
    // Hidden files are ignored.
    const hidden = repo({ "modifications/.DS_Store": "x", "modifications/player/.gitkeep": "", "modifications/player/2026-11-a.md": entry("A") })
    try {
        assert.equal(runIn(hidden, false).code, 0)
        assert.deepEqual(runIn(hidden, true), { code: 0, errors: [] })
    } finally {
        rmSync(hidden, { recursive: true, force: true })
    }
    for (const [files, expected] of cases) {
        const root = repo(files)
        try {
            runIn(root, false)
            const result = runIn(root, true)
            assert.equal(result.code, 1, String(expected))
            assert.match(result.errors.join("\n"), expected)
        } finally {
            rmSync(root, { recursive: true, force: true })
        }
    }
})

test("the repository's own index is up to date", () => {
    const root = path.resolve(import.meta.dirname, "..")
    assert.deepEqual(runIn(root, true), { code: 0, errors: [] })
})
