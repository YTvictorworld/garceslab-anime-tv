// The folder rules of the refactor (docs/architecture/folder-rules.md), as ESLint config. eslint.config.mjs
// builds its config with layerConfig(); tests/eslint-layers.test.ts lints fixtures with it.
//
// Each rule has its own id (layers/<id>): it is the core no-restricted-imports rule registered
// under several names, so two rules that match the same file don't replace each other's options.
// layers/relative-escape is the only rule of our own: it stops a relative path ("../..") from
// leaving a feature or one of the shared folders, which no-restricted-imports can't see.
import { readFileSync } from "node:fs"
import path from "node:path"
import tsParser from "@typescript-eslint/parser"
import { builtinRules } from "eslint/use-at-your-own-risk"

const restrictedImports = builtinRules.get("no-restricted-imports")

export const EXCEPTIONS_FILE = "tools/eslint-legacy-exceptions.txt"

const TS_FILES = ["**/*.ts", "**/*.tsx"]

// A relative import that names one of these layer folders: "./infrastructure/x", "../presentation".
const layer = name => `^\\.\\.?/(?:.*/)?${name}(?:/|$)`

/** The import rules: which files (`files`) may not import what (`patterns`, regular expressions). */
export const LAYER_RULES = [
    {
        id: "feature-root",
        files: ["app/**", "src/**"],
        patterns: [{
            regex: "^@/features/[^/]+/",
            message: "Import another feature only through its root, @/features/<name> (its index.ts re-exports contracts/). Inside a feature, use relative paths.",
        }],
    },
    {
        id: "shared-imports",
        files: ["src/shared/**", "src/platform/**"],
        patterns: [
            { regex: "^@/features(?:/|$)", message: "src/shared and src/platform never import features." },
            { regex: "^@/parked(?:/|$)", message: "Only src/composition imports parked modules." },
        ],
    },
    {
        // The files at a feature's root (its index.ts): the one way in from outside.
        id: "feature-index-imports",
        files: ["src/features/*"],
        patterns: [
            {
                regex: "^@/(?:api|platform|parked)(?:/|$)",
                message: "A feature's index.ts only re-exports its contracts/ and screens: no API, platform or parked modules.",
            },
            {
                regex: layer("(?:domain|application|infrastructure)"),
                message: "A feature's index.ts only re-exports contracts/ and the screens of presentation/.",
            },
        ],
    },
    {
        id: "domain-imports",
        files: ["src/features/*/domain/**"],
        patterns: [
            {
                regex: "^(?:react|react-dom|react-native|expo|expo-[^/]+|@expo/[^/]+|@react-native[^/]*/[^/]+)(?:/|$)",
                message: "domain/ is plain TypeScript: no React, React Native or Expo.",
            },
            { regex: "^@/(?:api|platform|parked)(?:/|$)", message: "domain/ doesn't import the API, the platform or parked modules." },
            {
                regex: layer("(?:application|contracts|infrastructure|presentation)"),
                message: "domain/ is the inner layer: it doesn't import application/, contracts/, infrastructure/ or presentation/.",
            },
        ],
    },
    {
        id: "application-imports",
        files: ["src/features/*/application/**"],
        patterns: [
            { regex: "^react-native(?:/|$)", message: "application/ doesn't import React Native." },
            { regex: "^@/(?:api|platform|parked)(?:/|$)", message: "application/ reaches the API through its ports.ts, implemented in infrastructure/." },
            { regex: layer("infrastructure"), message: "application/ declares ports.ts; it doesn't import infrastructure/." },
        ],
    },
    {
        id: "contracts-imports",
        files: ["src/features/*/contracts/**"],
        patterns: [
            { regex: layer("(?:infrastructure|presentation)"), message: "contracts/ imports only domain/ and application/." },
            { regex: "^@/(?:api|platform|parked)(?:/|$)", message: "contracts/ imports only domain/ and application/." },
        ],
    },
    {
        id: "presentation-imports",
        files: ["src/features/*/presentation/**"],
        patterns: [
            { regex: "^@/api(?:/|$)", message: "presentation/ uses application/ (through hooks), not the API directly." },
            { regex: layer("infrastructure"), message: "presentation/ uses application/, not infrastructure/." },
            { regex: "^@/parked(?:/|$)", message: "Only src/composition imports parked modules." },
        ],
    },
    {
        id: "infrastructure-imports",
        files: ["src/features/*/infrastructure/**"],
        patterns: [
            { regex: layer("presentation"), message: "infrastructure/ implements ports; it doesn't import presentation/." },
            { regex: "^@/parked(?:/|$)", message: "Only src/composition imports parked modules." },
        ],
    },
]

// Folders whose files may use relative imports only inside themselves (layers/relative-escape).
// Matched on the absolute path, so the rule works whatever directory ESLint runs from.
const SELF_CONTAINED = /^(.*?\/)src\/(features\/[^/]+|shared|platform|composition)\//

const relativeEscape = {
    meta: {
        type: "problem",
        docs: { description: "A relative import doesn't leave its feature or shared folder (use the @/ path)." },
        schema: [],
        messages: {
            escape: "\"{{source}}\" leaves {{root}}/. Import other folders with their @/ path (another feature: @/features/<name>).",
        },
    },
    create(context) {
        const file = path.resolve(context.physicalFilename).split(path.sep).join("/")
        const match = SELF_CONTAINED.exec(file)
        if (!match) return {}
        const name = `src/${match[2]}`
        const root = `${match[1]}${name}`
        const check = (node, source) => {
            if (typeof source !== "string" || !source.startsWith(".")) return
            const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), source))
            if (target !== root && !target.startsWith(`${root}/`)) {
                context.report({ node, messageId: "escape", data: { source, root: name } })
            }
        }
        const fromSource = node => node.source && check(node.source, node.source.value)
        return {
            ImportDeclaration: fromSource,
            ExportNamedDeclaration: fromSource,
            ExportAllDeclaration: fromSource,
            ImportExpression: node => node.source.type === "Literal" && check(node.source, node.source.value),
        }
    },
}

export const RULE_IDS = [...LAYER_RULES.map(rule => rule.id), "relative-escape"]

const plugin = {
    meta: { name: "layers" },
    rules: {
        ...Object.fromEntries(LAYER_RULES.map(rule => [rule.id, restrictedImports])),
        "relative-escape": relativeEscape,
    },
}

/**
 * Reads the inherited exceptions: "<rule> <file>" per line, "#" comments. Returns the entries
 * and the problems found (unknown rule, malformed line, duplicate).
 */
export function parseExceptions(text) {
    const entries = []
    const problems = []
    const seen = new Set()
    text.replace(/\r\n?/g, "\n").split("\n").forEach((raw, index) => {
        const line = raw.trim()
        if (!line || line.startsWith("#")) return
        const fields = line.split(/\s+/)
        if (fields.length !== 2) {
            problems.push(`line ${index + 1}: expected "<rule> <file>", got "${line}"`)
            return
        }
        const [rule, file] = fields
        if (!RULE_IDS.includes(rule)) {
            problems.push(`line ${index + 1}: unknown rule "${rule}" (rules: ${RULE_IDS.join(", ")})`)
            return
        }
        const key = `${rule} ${file}`
        if (seen.has(key)) problems.push(`line ${index + 1}: "${key}" is listed twice`)
        seen.add(key)
        entries.push({ rule, file })
    })
    return { entries, problems }
}

export function readExceptions(root) {
    const { entries, problems } = parseExceptions(readFileSync(path.join(root, EXCEPTIONS_FILE), "utf8"))
    if (problems.length) throw new Error(`${EXCEPTIONS_FILE}:\n  ${problems.join("\n  ")}`)
    return entries
}

/**
 * The flat config: the TypeScript parser for .ts/.tsx files and the folder rules, each one
 * skipping the files listed for it in `exceptions` ({ rule, file }[]).
 * @param {{ rule: string, file: string }[]} [exceptions]
 * @returns {import("eslint").Linter.Config[]}
 */
export function layerConfig(exceptions = []) {
    const skipped = id => exceptions.filter(entry => entry.rule === id).map(entry => entry.file)
    return [
        {
            files: TS_FILES,
            languageOptions: { parser: tsParser },
            // Exceptions go in the list (it only shrinks), not in eslint-disable comments. The
            // inherited comments for rules we don't load turn into warnings, which `npm run lint`
            // hides with --quiet (all our rules are errors).
            linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "off" },
            plugins: { layers: plugin },
        },
        ...LAYER_RULES.map(rule => ({
            files: rule.files.map(glob => `${glob}/*.{ts,tsx}`),
            ignores: skipped(rule.id),
            rules: { [`layers/${rule.id}`]: ["error", { patterns: rule.patterns }] },
        })),
        {
            files: ["src/**/*.{ts,tsx}"],
            ignores: skipped("relative-escape"),
            rules: { "layers/relative-escape": "error" },
        },
    ]
}
