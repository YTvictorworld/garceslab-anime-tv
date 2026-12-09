import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { ESLint } from "eslint"
import { EXCEPTIONS_FILE, LAYER_RULES, layerConfig, parseExceptions, readExceptions, RULE_IDS } from "../tools/eslint-layers.mjs"
import { addedEntries, run, staleEntries } from "../tools/eslint-exceptions-check.mjs"

// The folder rules of the refactor (docs/architecture/folder-rules.md), linted with ESLint's Node API.
// Each fixture in tests/fixtures/eslint-layers/ is a source file with two header lines:
//   // path: <where the file would be>     (the rules depend on the folder)
//   // expect: layers/<rule> | none        (the one rule that must fail, or none)
// The fixtures are .txt so neither tsc nor `npm run lint` reads them as code.

const ROOT = path.join(import.meta.dirname, "..")
const FIXTURES = path.join(import.meta.dirname, "fixtures", "eslint-layers")

type Fixture = { name: string, filePath: string, expect: string, code: string }

function readFixtures(): Fixture[] {
    return readdirSync(FIXTURES).filter(name => name.endsWith(".txt")).sort().map(name => {
        const code = readFileSync(path.join(FIXTURES, name), "utf8")
        const filePath = /^\/\/ path: (.+)$/m.exec(code)?.[1]
        const expect = /^\/\/ expect: (.+)$/m.exec(code)?.[1]
        assert.ok(filePath && expect, `${name}: missing "// path:" or "// expect:" line`)
        return { name, filePath, expect, code }
    })
}

async function lint(code: string, filePath: string, exceptions: { rule: string, file: string }[] = [], cwd = ROOT) {
    const eslint = new ESLint({ cwd, overrideConfigFile: true, overrideConfig: layerConfig(exceptions) })
    const [result] = await eslint.lintText(code, { filePath: path.join(cwd, filePath) })
    return result.messages
}

const errorsOf = (messages: { ruleId: string | null, severity: number, message: string }[]) =>
    messages.filter(message => message.severity === 2).map(message => message.ruleId ?? `fatal: ${message.message}`)

const fixtures = readFixtures()

for (const fixture of fixtures) {
    test(`fixture ${fixture.name}: ${fixture.expect === "none" ? "passes" : `fails ${fixture.expect}`}`, async () => {
        const errors = errorsOf(await lint(fixture.code, fixture.filePath))
        assert.deepEqual(errors, fixture.expect === "none" ? [] : [fixture.expect])
    })
}

test("every rule has a fixture that breaks it and is caught", () => {
    const broken = new Set(fixtures.map(fixture => fixture.expect))
    for (const id of RULE_IDS) assert.ok(broken.has(`layers/${id}`), `no failing fixture for layers/${id}`)
})

test("every rule has a fixture for its folder that passes", () => {
    const passing = fixtures.filter(fixture => fixture.expect === "none").map(fixture => fixture.filePath)
    for (const rule of LAYER_RULES) {
        const folders = rule.files.map(glob => new RegExp(`^${glob.replace("/**", "/").replace("*", "[^/]+")}`))
        assert.ok(passing.some(file => folders.some(folder => folder.test(file))), `no passing fixture under ${rule.files.join(", ")}`)
    }
})

test("an inherited exception skips only its own rule and file", async () => {
    const code = 'import React from "react"\nimport { usePlayback } from "../../player"\n'
    const file = "src/features/home/domain/feed.ts"
    assert.deepEqual(errorsOf(await lint(code, file)), ["layers/domain-imports", "layers/relative-escape"])
    assert.deepEqual(errorsOf(await lint(code, file, [{ rule: "domain-imports", file }])), ["layers/relative-escape"])
    assert.deepEqual(
        errorsOf(await lint(code, file, [{ rule: "domain-imports", file: "src/features/home/domain/other.ts" }])),
        ["layers/domain-imports", "layers/relative-escape"],
    )
})

test("the repository's exceptions list is valid and the config loads it", async () => {
    const entries = readExceptions(ROOT)
    for (const entry of entries) assert.ok(RULE_IDS.includes(entry.rule))
    const eslint = new ESLint({ cwd: ROOT })
    const config = await eslint.calculateConfigForFile(path.join(ROOT, "src/features/x/domain/y.ts"))
    assert.deepEqual(config.rules["layers/domain-imports"][0], 2)
})

test("parseExceptions reads entries and reports bad lines", () => {
    const { entries, problems } = parseExceptions([
        "# comment",
        "",
        "feature-root   app/a.tsx",
        "feature-root app/a.tsx",
        "no-such-rule app/b.tsx",
        "feature-root",
    ].join("\n"))
    assert.deepEqual(entries, [{ rule: "feature-root", file: "app/a.tsx" }, { rule: "feature-root", file: "app/a.tsx" }])
    assert.equal(problems.length, 3)
    assert.match(problems[0], /listed twice/)
    assert.match(problems[1], /unknown rule "no-such-rule"/)
    assert.match(problems[2], /expected "<rule> <file>"/)
})

test("addedEntries: the list only shrinks", () => {
    const base = "# header\nfeature-root app/a.tsx\nfeature-root app/b.tsx\n"
    assert.deepEqual(addedEntries(base, "feature-root app/a.tsx\n"), [])
    assert.deepEqual(addedEntries(base, "# other comment\nfeature-root  app/b.tsx\nfeature-root app/a.tsx\n"), [])
    assert.deepEqual(addedEntries(base, base + "feature-root app/c.tsx\n"), ["feature-root app/c.tsx"])
    assert.deepEqual(addedEntries(null, "feature-root app/c.tsx\n"), [])
})

function scratchRepo(files: Record<string, string>) {
    const root = mkdtempSync(path.join(tmpdir(), "eslint-layers-"))
    for (const [rel, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
        writeFileSync(path.join(root, rel), text)
    }
    return root
}

test("staleEntries: a listed file that follows its rule, or is gone, must leave the list", async () => {
    const root = scratchRepo({
        "app/still.tsx": 'import { X } from "@/features/player/presentation/x"\nexport default X\n',
        "app/fixed.tsx": 'import { X } from "@/features/player"\nexport default X\n',
    })
    try {
        const stale = await staleEntries(root, [
            { rule: "feature-root", file: "app/still.tsx" },
            { rule: "feature-root", file: "app/fixed.tsx" },
            { rule: "feature-root", file: "app/gone.tsx" },
        ])
        assert.deepEqual(stale, [
            "feature-root app/fixed.tsx: the file follows the rule now",
            "feature-root app/gone.tsx: the file doesn't exist",
        ])
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test("run --base fails when a pull request adds an exception, and passes when it removes one", async () => {
    const list = "# header\nfeature-root app/a.tsx\nfeature-root app/b.tsx\n"
    const root = scratchRepo({ [EXCEPTIONS_FILE]: list })
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "ignore" })
    try {
        git("init", "-q")
        git("-c", "user.name=test", "-c", "user.email=test@example.invalid", "commit", "-q", "--allow-empty", "-m", "empty")
        git("add", ".")
        git("-c", "user.name=test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "list")
        const quiet = { log: () => {}, error: () => {} }

        writeFileSync(path.join(root, EXCEPTIONS_FILE), list + "feature-root app/c.tsx\n")
        const errors: string[] = []
        assert.equal(await run(root, ["--base", "HEAD"], { log: () => {}, error: (message: string) => errors.push(message) }), 1)
        assert.match(errors.join("\n"), /feature-root app\/c\.tsx/)

        writeFileSync(path.join(root, EXCEPTIONS_FILE), "feature-root app/a.tsx\n")
        assert.equal(await run(root, ["--base", "HEAD"], quiet), 0)
        // A base without the list (before this check existed) has nothing to compare.
        assert.equal(await run(root, ["--base", "HEAD~1"], quiet), 0)
        assert.equal(await run(root, ["--base", "no-such-ref"], quiet), 2)
        assert.equal(await run(root, ["--bogus"], quiet), 2)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})
