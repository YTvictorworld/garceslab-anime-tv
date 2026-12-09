#!/usr/bin/env node
// Builds the tables of pages in docs/README.md from the header of each page.
//
// Every page sits in a topic folder, docs/<topic>/<page>.md (screenshots in docs/images/), and
// starts with a two-line header:
//
//   # <Title of the page>
//   <!-- summary: <one line: what the page covers, for the index> -->
//
// docs/README.md has a pair of markers per topic folder:
//
//   <!-- BEGIN GENERATED INDEX: <topic> -->
//   <!-- END GENERATED INDEX: <topic> -->
//
// and this tool writes, between them, a table of that folder's pages (A-Z by file name) with each
// page's title and summary. Everything outside the markers is written by hand.
//
//   node tools/docs-index.mjs           rewrite the tables in docs/README.md
//   node tools/docs-index.mjs --check   change nothing; fail if a table is stale or a page
//                                       breaks the rules (what CI runs)
//
// No dependencies: CI runs it before `npm ci`.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/
const PAGE = /^[a-z0-9]+(-[a-z0-9]+)*\.md$/
const TITLE = /^# (.*\S)\s*$/
const SUMMARY = /^<!-- summary: (.*\S) -->$/
const BEGIN = /^<!-- BEGIN GENERATED INDEX: (.*) -->$/
const END = /^<!-- END GENERATED INDEX: (.*) -->$/

export const beginMarker = topic => `<!-- BEGIN GENERATED INDEX: ${topic} -->`
export const endMarker = topic => `<!-- END GENERATED INDEX: ${topic} -->`

/** The title and summary of a page's two-line header, with the problems found. */
export function parseHeader(text, relPath) {
    const [first = "", second = ""] = text.replace(/\r\n?/g, "\n").split("\n")
    const problems = []
    const title = TITLE.exec(first)?.[1] ?? ""
    const summary = SUMMARY.exec(second)?.[1] ?? ""
    if (!title) problems.push(`${relPath}: the first line must be the title ("# <title>")`)
    if (!summary) problems.push(`${relPath}: the second line must be the summary ("<!-- summary: <one line> -->")`)
    return { title, summary, problems }
}

/** The topic folders and pages of docs/, with the problems found. */
export function collectPages(root) {
    const dir = path.join(root, "docs")
    const topics = []
    const pages = []
    const problems = []
    if (!existsSync(dir)) return { topics, pages, problems: ["docs/ is missing"] }

    // Hidden files (.DS_Store, .gitkeep) are not pages.
    const visible = names => names.filter(name => !name.startsWith(".")).sort()
    for (const name of visible(readdirSync(dir))) {
        const full = path.join(dir, name)
        if (name === "images") continue
        if (statSync(full).isFile()) {
            if (name !== "README.md") problems.push(`docs/${name}: a page must sit in a topic folder (docs/<topic>/<page>.md); screenshots go in docs/images/`)
            continue
        }
        if (!KEBAB.test(name)) {
            problems.push(`docs/${name}/: topic folder names use a-z, 0-9 and single hyphens`)
            continue
        }
        const children = visible(readdirSync(full))
        if (children.length === 0) {
            problems.push(`docs/${name}/: empty topic folder (git doesn't keep it); add a page or remove it`)
            continue
        }
        topics.push(name)
        for (const file of children) {
            const rel = `docs/${name}/${file}`
            if (statSync(path.join(full, file)).isDirectory()) {
                problems.push(`${rel}/: folders go one level deep only (docs/<topic>/<page>.md)`)
                continue
            }
            if (!PAGE.test(file)) {
                problems.push(`${rel}: only pages go in a topic folder, named <name>.md in English (a-z, 0-9 and single hyphens); screenshots go in docs/images/`)
                continue
            }
            const header = parseHeader(readFileSync(path.join(full, file), "utf8"), rel)
            problems.push(...header.problems)
            if (!header.problems.length) pages.push({ topic: name, file, title: header.title, summary: header.summary })
        }
    }
    return { topics, pages, problems }
}

const escapeCell = text => text.replace(/\\/g, "\\\\").replace(/\|/g, "\\|")
const escapeLinkText = text => escapeCell(text).replace(/([[\]])/g, "\\$1")
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** The table of one topic's pages (A-Z by file name), as lines. */
export function renderTable(topic, pages) {
    const rows = pages
        .filter(page => page.topic === topic)
        .sort((a, b) => byName(a.file, b.file))
        .map(page => `| [${escapeLinkText(page.title)}](${topic}/${page.file}) | ${escapeCell(page.summary)} |`)
    return ["| Page | What it covers |", "|---|---|", ...rows]
}

/**
 * docs/README.md with the text between each topic's markers replaced by its table. Each topic
 * folder needs exactly one pair of markers, and there can't be markers for a folder that
 * doesn't exist.
 */
export function replaceTables(document, topics, pages) {
    const lines = document.split("\n")
    const problems = []
    const found = new Map()
    lines.forEach((line, index) => {
        const begin = BEGIN.exec(line)
        const end = END.exec(line)
        const topic = begin?.[1] ?? end?.[1]
        if (topic === undefined) return
        if (!found.has(topic)) found.set(topic, { begins: [], ends: [] })
        found.get(topic)[begin ? "begins" : "ends"].push(index)
    })
    for (const topic of topics) {
        const markers = found.get(topic)
        if (!markers || markers.begins.length !== 1 || markers.ends.length !== 1) {
            problems.push(`docs/README.md: needs exactly one "${beginMarker(topic)}" line and one "${endMarker(topic)}" line for the folder docs/${topic}/`)
        } else if (markers.begins[0] > markers.ends[0]) {
            problems.push(`docs/README.md: "${beginMarker(topic)}" must come before its END line`)
        }
    }
    for (const topic of found.keys()) {
        if (!topics.includes(topic)) problems.push(`docs/README.md: markers for "${topic}", but there is no topic folder docs/${topic}/`)
    }
    if (problems.length) return { document, problems }

    const out = []
    let skipping = false
    for (const line of lines) {
        const begin = BEGIN.exec(line)
        if (begin) {
            out.push(line, "", ...renderTable(begin[1], pages), "")
            skipping = true
            continue
        }
        if (END.test(line)) skipping = false
        if (!skipping) out.push(line)
    }
    return { document: out.join("\n"), problems }
}

/** Runs the tool. Returns the exit code; messages go to `log` / `error`. */
export function run(root, { check = false, log = console.log, error = console.error } = {}) {
    const readmePath = path.join(root, "docs", "README.md")
    const { topics, pages, problems } = collectPages(root)
    if (!existsSync(readmePath)) problems.push("docs/README.md is missing")
    if (problems.length) {
        for (const problem of problems) error(problem)
        return 1
    }
    // Compared with LF line endings, so a Windows checkout (CRLF) isn't "stale".
    const raw = readFileSync(readmePath, "utf8")
    const current = raw.replace(/\r\n/g, "\n")
    const result = replaceTables(current, topics, pages)
    if (result.problems.length) {
        for (const problem of result.problems) error(problem)
        return 1
    }
    const summary = `${pages.length} pages in ${topics.length} topics`
    if (check) {
        if (result.document !== current) {
            error("The tables in docs/README.md are stale: run `npm run docs:index` and commit the result.")
            return 1
        }
        log(`docs/README.md tables are up to date (${summary}).`)
        return 0
    }
    if (result.document !== raw) writeFileSync(readmePath, result.document)
    log(`docs/README.md tables ${result.document === current ? "already up to date" : "written"} (${summary}).`)
    return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const args = process.argv.slice(2)
    const unknown = args.filter(arg => arg !== "--check")
    if (unknown.length) {
        console.error(`Unknown argument: ${unknown.join(" ")} (only --check)`)
        process.exit(2)
    }
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
    process.exit(run(root, { check: args.includes("--check") }))
}
