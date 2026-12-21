import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import ts from "typescript"

// On the webOS TV the one-character ellipsis (U+2026) is drawn vertically centred with the app's
// font, so "Searching for a release…" shows the dots mid-line. Texts the app shows use three
// periods instead. This scans only string literals, template text and JSX text under app/ and
// src/ (comments and regular expressions are left alone), so it rarely flags anything else.

const root = path.join(import.meta.dirname, "..")
const generatedDir = path.join(root, "src", "api", "generated")
const ELLIPSIS = "…"

/** Where `text` (a .ts/.tsx source) has an ellipsis glyph in a string or JSX text: "line: text". */
function ellipsisStrings(text: string, fileName = "file.tsx") {
    const kind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind)
    const found: string[] = []
    const visit = (node: ts.Node) => {
        if (
            ts.isStringLiteral(node)
            || ts.isNoSubstitutionTemplateLiteral(node)
            || ts.isTemplateHead(node)
            || ts.isTemplateMiddle(node)
            || ts.isTemplateTail(node)
            || ts.isJsxText(node)
        ) {
            if (node.text.includes(ELLIPSIS)) {
                const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
                found.push(`${line}: ${node.text.trim()}`)
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(source)
    return found
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
        const full = path.join(dir, item.name)
        if (item.isDirectory()) return full === generatedDir ? [] : sourceFiles(full)
        return /\.(ts|tsx)$/.test(item.name) && !item.name.endsWith(".d.ts") ? [full] : []
    })
}

test("an ellipsis glyph is found in strings, template text and JSX text", () => {
    assert.equal(ellipsisStrings('const a = "Saving…"').length, 1)
    assert.equal(ellipsisStrings("const a = 'Saving…'").length, 1)
    assert.equal(ellipsisStrings('const a = "Saving\\u2026"').length, 1)
    assert.equal(ellipsisStrings("const a = `Saving…`").length, 1)
    assert.equal(ellipsisStrings("const a = `Downloading… ${p}% of ${n}…`").length, 2)
    assert.equal(ellipsisStrings("const a = <Text>Loading more…</Text>").length, 1)
    assert.equal(ellipsisStrings('const a = <Button label="Saving…" />').length, 1)
})

test("comments, regular expressions and three periods are not flagged", () => {
    assert.deepEqual(ellipsisStrings("// Shows \"Saving…\" while it waits\nconst a = 1"), [])
    assert.deepEqual(ellipsisStrings("/** \"Installing…\" state. */\nexport const a = 1"), [])
    assert.deepEqual(ellipsisStrings("const a = <Text>{/* busy… */}Saving...</Text>"), [])
    assert.deepEqual(ellipsisStrings("const a = /downloading…/"), [])
    assert.deepEqual(ellipsisStrings('const a = "Saving..."'), [])
})

test("no text of the app uses the ellipsis glyph (write three periods instead)", () => {
    const files = [...sourceFiles(path.join(root, "app")), ...sourceFiles(path.join(root, "src"))]
    assert.ok(files.length > 100, "the app's source files are read")
    const found = files.flatMap(file =>
        ellipsisStrings(readFileSync(file, "utf8"), file).map(where => `${path.relative(root, file)}:${where}`))
    assert.deepEqual(found, [])
})
