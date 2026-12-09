import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { checkLinks, extractLinks, markdownFiles, resolveTarget, run } from "../tools/links-check.mjs"

// The link check CI runs: relative links in the Markdown files must point to files that exist,
// so moving a docs page can't break them silently.

const targets = (text: string) => extractLinks(text).map(({ line, target }: { line: number, target: string }) => `${line}:${target}`)

function repo(files: Record<string, string>) {
    const root = mkdtempSync(path.join(tmpdir(), "links-check-"))
    execFileSync("git", ["init", "-q"], { cwd: root })
    for (const [rel, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
        writeFileSync(path.join(root, rel), text)
    }
    return root
}

function runIn(root: string) {
    const errors: string[] = []
    const logs: string[] = []
    const code = run(root, { log: (message: string) => logs.push(message), error: (message: string) => errors.push(message) })
    return { code, errors, logs }
}

test("links, images, reference definitions and src/href attributes are found", () => {
    assert.deepEqual(targets([
        "See [a](a.md) and ![shot](../images/x.webp \"title\").",
        "[![badge](b.svg)](c.md#part) [angle](<d e.md>)",
        "[ref]: ref.md",
        "   [ref2]: <ref2.md> \"title\"",
        '<img src="img.webp" width="100"> <a href="page.md">x</a>',
        "[route](app/(app)/player.tsx) and (a parenthesis [x](y.md)).",
    ].join("\n")), [
        "1:a.md", "1:../images/x.webp",
        "2:b.svg", "2:c.md#part", "2:d e.md",
        "3:ref.md",
        "4:ref2.md",
        "5:img.webp", "5:page.md",
        "6:app/(app)/player.tsx", "6:y.md",
    ])
})

test("code blocks, code spans and footnotes are skipped", () => {
    assert.deepEqual(targets([
        "```markdown",
        "[in a fence](gone.md)",
        "```",
        "~~~~",
        "[tilde](gone.md)",
        "```",
        "[still fenced](gone.md)",
        "~~~~",
        "Inline `[code](gone.md)` and ``[double `x`](gone.md)`` but [real](real.md).",
        "[^1]: a footnote, not a link",
        "- a list",
        "    - nested",
        "",
        "      ```markdown",
        "      [in a nested fence](docs/<topic>/page.md)",
        "      ```",
    ].join("\n")), ["9:real.md"])
    // Windows line endings.
    assert.deepEqual(targets("[a](a.md)\r\n[b](b.md)\r\n"), ["1:a.md", "2:b.md"])
})

test("targets resolve from the file's folder; web links and headings of the page are skipped", () => {
    assert.equal(resolveTarget("docs/features/a.md", "../images/x.webp"), "docs/images/x.webp")
    assert.equal(resolveTarget("docs/features/a.md", "seasons.md#the-row"), "docs/features/seasons.md")
    assert.equal(resolveTarget("docs/README.md", "../webos/README.md?plain=1"), "webos/README.md")
    assert.equal(resolveTarget("docs/README.md", "my%20page.md"), "docs/my page.md")
    assert.equal(resolveTarget("docs/features/a.md", "/CONTRIBUTING.md"), "CONTRIBUTING.md")
    assert.equal(resolveTarget("README.md", "../outside.md"), "../outside.md")
    for (const skipped of ["#heading", "https://example.com/x.md", "mailto:someone@example.com", "HTTP://EXAMPLE.COM", ""]) {
        assert.equal(resolveTarget("README.md", skipped), null, skipped)
    }
})

test("broken links are reported with file and line; files and folders that exist pass", () => {
    const root = repo({
        "README.md": "[docs](docs/README.md) [folder](docs/) [gone](docs/gone.md)\n[out](../outside.md)\n",
        "docs/README.md": "[page](features/a.md#x) [moved](a.md)\n",
        "docs/features/a.md": "# A\n<!-- summary: s -->\n\n![shot](../images/x.webp) ![old](images/x.webp)\n[web](https://example.com/gone.md) [here](#a)\n",
        "docs/images/x.webp": "x",
    })
    try {
        const { broken, checked } = checkLinks(root, markdownFiles(root))
        assert.equal(checked, 8)
        assert.deepEqual(broken, [
            "README.md:1: broken link to docs/gone.md (docs/gone.md doesn't exist)",
            "README.md:2: broken link to ../outside.md (../outside.md doesn't exist)",
            "docs/README.md:1: broken link to a.md (docs/a.md doesn't exist)",
            "docs/features/a.md:4: broken link to images/x.webp (docs/features/images/x.webp doesn't exist)",
        ])
        const result = runIn(root)
        assert.equal(result.code, 1)
        assert.match(result.errors.at(-1) ?? "", /4 broken link\(s\)/)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test("only Markdown files git would track are checked, never node_modules or ignored ones", () => {
    const root = repo({
        ".gitignore": "ignored/\n",
        "README.md": "[ok](README.md)\n",
        "ignored/a.md": "[gone](gone.md)\n",
        "node_modules/pkg/README.md": "[gone](gone.md)\n",
        "notes.txt": "[gone](gone.md)\n",
    })
    try {
        assert.deepEqual(markdownFiles(root), ["README.md"])
        const result = runIn(root)
        assert.deepEqual({ code: result.code, errors: result.errors }, { code: 0, errors: [] })
        assert.match(result.logs.join(), /All 1 relative links/)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test("the repository's own Markdown links all point to files that exist", () => {
    const root = path.resolve(import.meta.dirname, "..")
    const { broken } = checkLinks(root, markdownFiles(root))
    assert.deepEqual(broken, [])
})
