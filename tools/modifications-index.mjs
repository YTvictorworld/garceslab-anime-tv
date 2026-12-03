#!/usr/bin/env node
// Builds the index of MODIFICATIONS.md from the change files in modifications/
// (one file per change, modifications/<topic>/<YYYY-MM>-<slug>.md), see
// modifications/README.md.
//
//   node tools/modifications-index.mjs           rewrite the index
//   node tools/modifications-index.mjs --check   fail if the index is stale or an entry is invalid
//
// No dependencies: CI runs it before `npm ci`.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const BEGIN = "<!-- BEGIN GENERATED INDEX -->"
export const END = "<!-- END GENERATED INDEX -->"

const NAME = /^\d{4}-(0[1-9]|1[0-2])-[a-z0-9]+(-[a-z0-9]+)*\.md$/
const TOPIC = /^[a-z0-9]+(-[a-z0-9]+)*$/
const DATE = /^Date: (\d{4}-(0[1-9]|1[0-2]))\s*$/
const FILES = /^Files: *(.*)$/

/**
 * Reads one change file. The header is everything before the first "## " line
 * (the original text starts there): a "# " title on the first line, then a
 * "Date: YYYY-MM" line and a non-empty "Files:" line.
 */
export function parseEntry(text, relPath) {
    const problems = []
    const lines = text.replace(/\r\n?/g, "\n").split("\n")
    const firstSection = lines.findIndex(line => line.startsWith("## "))
    const header = firstSection === -1 ? lines : lines.slice(0, firstSection)

    const titleMatch = /^# (.+)$/.exec(lines[0] ?? "")
    const title = titleMatch ? titleMatch[1].trim() : ""
    if (!title) problems.push(`${relPath}: the first line must be the title ("# <what changed> (#N)")`)

    const dates = header.map(line => DATE.exec(line)).filter(Boolean)
    const anyDate = header.some(line => line.startsWith("Date:"))
    let date = ""
    if (dates.length === 1) date = dates[0][1]
    else if (dates.length > 1) problems.push(`${relPath}: more than one "Date:" line`)
    else if (anyDate) problems.push(`${relPath}: "Date:" must be "Date: YYYY-MM"`)
    else problems.push(`${relPath}: missing "Date: YYYY-MM" line`)

    const files = header.map(line => FILES.exec(line)).filter(Boolean)
    if (files.length === 0) problems.push(`${relPath}: missing "Files:" line`)
    else if (files.length > 1) problems.push(`${relPath}: more than one "Files:" line`)
    else if (!files[0][1].trim()) problems.push(`${relPath}: the "Files:" line is empty`)

    const name = path.posix.basename(relPath)
    if (date && NAME.test(name) && !name.startsWith(`${date}-`)) {
        problems.push(`${relPath}: the file name starts with ${name.slice(0, 7)} but "Date:" says ${date}`)
    }
    return { title, date, problems }
}

/** Every change file under modifications/, with the problems found. */
export function collectEntries(root) {
    const dir = path.join(root, "modifications")
    const entries = []
    const problems = []
    if (!existsSync(dir)) return { entries, problems: ["modifications/ is missing"] }

    // Hidden files (.DS_Store, .gitkeep) are not changes.
    const visible = names => names.filter(name => !name.startsWith(".")).sort()
    for (const name of visible(readdirSync(dir))) {
        const full = path.join(dir, name)
        if (statSync(full).isFile()) {
            if (name !== "README.md") problems.push(`modifications/${name}: outside a topic folder (use modifications/<topic>/<YYYY-MM>-<slug>.md)`)
            continue
        }
        const topic = name
        if (!TOPIC.test(topic)) problems.push(`modifications/${topic}/: topic folder names are lowercase words joined by "-"`)
        for (const file of visible(readdirSync(full))) {
            const rel = `modifications/${topic}/${file}`
            if (statSync(path.join(full, file)).isDirectory()) {
                problems.push(`${rel}/: no folders inside a topic folder`)
                continue
            }
            if (!file.endsWith(".md")) {
                problems.push(`${rel}: not a .md file`)
                continue
            }
            if (!NAME.test(file)) problems.push(`${rel}: name it <YYYY-MM>-<slug>.md (lowercase, words joined by "-")`)
            const entry = parseEntry(readFileSync(path.join(full, file), "utf8"), rel)
            problems.push(...entry.problems)
            entries.push({ topic, file, path: rel, title: entry.title, date: entry.date })
        }
    }
    return { entries, problems }
}

const escapeLinkText = text => text.replace(/([\\[\]])/g, "\\$1")

/** The PR number in a title ending with "(#N)", or 0. */
export function prNumber(title) {
    const match = /\(#(\d+)\)\s*$/.exec(title)
    return match ? Number(match[1]) : 0
}

/**
 * The index: one "### topic" list per folder (A-Z), newest first. Dates are
 * months, so within a month a higher PR number counts as newer, and changes
 * without a PR come last; then by title.
 */
export function renderIndex(entries) {
    const byTopic = new Map()
    for (const entry of entries) {
        if (!byTopic.has(entry.topic)) byTopic.set(entry.topic, [])
        byTopic.get(entry.topic).push(entry)
    }
    const out = []
    for (const topic of [...byTopic.keys()].sort()) {
        const list = byTopic.get(topic).slice().sort((a, b) =>
            b.date.localeCompare(a.date) || prNumber(b.title) - prNumber(a.title) || a.title.localeCompare(b.title) || a.file.localeCompare(b.file))
        out.push(`### ${topic}`, "")
        for (const entry of list) out.push(`- ${entry.date} · [${escapeLinkText(entry.title)}](${entry.path})`)
        out.push("")
    }
    return out.join("\n")
}

/** MODIFICATIONS.md with the text between the markers replaced by `index`. */
export function replaceIndex(document, index) {
    const begin = document.indexOf(BEGIN)
    const end = document.indexOf(END)
    if (begin === -1 || end === -1 || end < begin || document.indexOf(BEGIN, begin + 1) !== -1 || document.indexOf(END, end + 1) !== -1) {
        throw new Error(`MODIFICATIONS.md needs exactly one ${BEGIN} followed by one ${END}`)
    }
    return `${document.slice(0, begin + BEGIN.length)}\n\n${index}${index ? "\n" : ""}${document.slice(end)}`
}

/** Runs the tool. Returns the exit code; messages go to `log` / `error`. */
export function run(root, { check = false, log = console.log, error = console.error } = {}) {
    const docPath = path.join(root, "MODIFICATIONS.md")
    const { entries, problems } = collectEntries(root)
    // Compared with LF line endings, so a Windows checkout (CRLF) isn't "stale".
    const raw = readFileSync(docPath, "utf8")
    const current = raw.replace(/\r\n/g, "\n")
    let next
    try {
        next = replaceIndex(current, renderIndex(entries.filter(entry => entry.title && entry.date)))
    } catch (e) {
        problems.push(e.message)
    }
    if (problems.length) {
        for (const problem of problems) error(problem)
        return 1
    }
    if (check) {
        if (next !== current) {
            error("The index in MODIFICATIONS.md is stale: run `npm run modifications:index` and commit the result.")
            return 1
        }
        log(`MODIFICATIONS.md index is up to date (${entries.length} changes).`)
        return 0
    }
    if (next !== raw) writeFileSync(docPath, next)
    log(`MODIFICATIONS.md index ${next === current ? "already up to date" : "written"} (${entries.length} changes).`)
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
