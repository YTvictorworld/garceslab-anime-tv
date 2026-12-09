#!/usr/bin/env node
// Checks that the relative links of the repository's Markdown files point to files that exist,
// so moving or renaming a page fails CI until every link to it is fixed.
//
// In every Markdown file (*.md) that git tracks or would track (not ignored, not in
// node_modules/), it checks [text](target), ![alt](target), reference definitions
// ("[name]: target") and src="target" / href="target" in HTML tags. A relative target must exist
// (a file or a folder), relative to the Markdown file; a target starting with "/" is relative to
// the repository root. Not checked: web links (https:, mailto:, ...), links to a heading of the
// same page (#...) and, for now, the heading part of a link (page.md#heading checks page.md
// only). Fenced code blocks and `code` spans are skipped.
//
//   node tools/links-check.mjs     prints every broken link and exits 1 if there is one
//
// No dependencies: CI runs it before `npm ci`.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

// Any indent: a fence inside a nested list item is indented by four spaces or more.
const FENCE = /^[ \t]*(`{3,}|~{3,})/
const REFERENCE = /^ {0,3}\[(?!\^)[^\]]+\]:[ \t]+(\S+)/
const HTML_ATTR = /\b(?:src|href)="([^"]*)"/g
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** Drops `code` spans (any number of backticks) from one line. */
const stripCode = line => line.replace(/(`+)(?:(?!\1)[^])*?\1/g, "")

/** The target of an inline link that starts right after "](", or null. */
function inlineTarget(rest) {
    if (rest.startsWith("<")) {
        const end = rest.indexOf(">")
        return end === -1 ? null : rest.slice(1, end)
    }
    // A target may hold balanced parentheses, e.g. app/(app)/player.tsx.
    let depth = 0
    let i = 0
    for (; i < rest.length; i++) {
        const c = rest[i]
        if (c === " " || c === "\t") break
        if (c === "(") depth++
        else if (c === ")") {
            if (depth === 0) break
            depth--
        }
    }
    return i === 0 ? null : rest.slice(0, i)
}

/** Every link target of a Markdown text, with its line number (1-based). */
export function extractLinks(text) {
    const links = []
    let fence = ""
    const lines = text.replace(/\r\n?/g, "\n").split("\n")
    lines.forEach((raw, index) => {
        const lineNo = index + 1
        const fenceMatch = FENCE.exec(raw)
        if (fenceMatch) {
            const marker = fenceMatch[1]
            if (!fence) {
                fence = marker
                return
            }
            if (marker[0] === fence[0] && marker.length >= fence.length && raw.trim() === marker) {
                fence = ""
                return
            }
        }
        if (fence) return
        const line = stripCode(raw)

        const reference = REFERENCE.exec(line)
        if (reference) links.push({ line: lineNo, target: reference[1].replace(/^<(.*)>$/, "$1") })

        let from = 0
        for (;;) {
            const at = line.indexOf("](", from)
            if (at === -1) break
            const target = inlineTarget(line.slice(at + 2))
            if (target) links.push({ line: lineNo, target })
            from = at + 2
        }

        for (const match of line.matchAll(HTML_ATTR)) {
            if (match[1]) links.push({ line: lineNo, target: match[1] })
        }
    })
    return links
}

/**
 * The repository path a target points to (relative to `root`), or null when the target isn't
 * checked: a web link, a heading of the same page, an empty target.
 */
export function resolveTarget(fileRel, target) {
    if (target.startsWith("#") || SCHEME.test(target)) return null
    let filePath = target.split("#")[0].split("?")[0]
    if (!filePath) return null
    try {
        filePath = decodeURIComponent(filePath)
    } catch {
        // Not valid percent-encoding: check it as written.
    }
    if (filePath.startsWith("/")) return path.posix.normalize(filePath.slice(1))
    return path.posix.normalize(path.posix.join(path.posix.dirname(fileRel), filePath))
}

/** The Markdown files git tracks or would track (not ignored), outside node_modules/. */
export function markdownFiles(root) {
    const out = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"], { cwd: root, encoding: "utf8" })
    const files = [...new Set(out.split("\0").filter(Boolean))]
    return files
        .filter(file => !file.split("/").includes("node_modules"))
        .filter(file => existsSync(path.join(root, file)))
        .sort()
}

/** Every broken link of `files` (repository paths of Markdown files), and how many were checked. */
export function checkLinks(root, files) {
    const broken = []
    let checked = 0
    for (const file of files) {
        for (const { line, target } of extractLinks(readFileSync(path.join(root, file), "utf8"))) {
            const resolved = resolveTarget(file, target)
            if (resolved === null) continue
            checked++
            if (resolved.startsWith("../") || resolved === ".." || !existsSync(path.join(root, resolved))) {
                broken.push(`${file}:${line}: broken link to ${target} (${resolved} doesn't exist)`)
            }
        }
    }
    return { broken, checked }
}

/** Runs the tool. Returns the exit code; messages go to `log` / `error`. */
export function run(root, { log = console.log, error = console.error } = {}) {
    const { broken, checked } = checkLinks(root, markdownFiles(root))
    if (broken.length) {
        for (const message of broken) error(message)
        error(`${broken.length} broken link(s): fix the path, or the link if the file moved.`)
        return 1
    }
    log(`All ${checked} relative links point to files that exist.`)
    return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const args = process.argv.slice(2)
    if (args.length) {
        console.error(`Unknown argument: ${args.join(" ")} (the tool takes none)`)
        process.exit(2)
    }
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
    process.exit(run(root))
}
