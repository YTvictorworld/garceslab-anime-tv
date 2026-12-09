#!/usr/bin/env node
// The inherited exceptions of the folder rules can only shrink (docs/architecture/folder-rules.md):
//
//   node tools/eslint-exceptions-check.mjs             every listed file still breaks its rule
//                                                      (otherwise the line must be deleted)
//   node tools/eslint-exceptions-check.mjs --base REF  the list has no entry that REF's copy
//                                                      doesn't have (CI: the base branch)
//
// Exit codes: 0 fine, 1 a stale or new entry, 2 usage error.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { ESLint } from "eslint"
import { EXCEPTIONS_FILE, layerConfig, parseExceptions, readExceptions } from "./eslint-layers.mjs"

const key = entry => `${entry.rule} ${entry.file}`

/** Entries of `current` that `base` doesn't have (base: null when the base has no list yet). */
export function addedEntries(baseText, currentText) {
    if (baseText === null) return []
    const old = new Set(parseExceptions(baseText).entries.map(key))
    return parseExceptions(currentText).entries.map(key).filter(entry => !old.has(entry))
}

/** Listed files that no longer break their rule (or no longer exist). */
export async function staleEntries(root, entries) {
    const eslint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: layerConfig([]) })
    const stale = []
    for (const entry of entries) {
        const file = path.join(root, entry.file)
        if (!existsSync(file)) {
            stale.push(`${key(entry)}: the file doesn't exist`)
            continue
        }
        const [result] = await eslint.lintFiles([file])
        if (!result.messages.some(message => message.ruleId === `layers/${entry.rule}`)) {
            stale.push(`${key(entry)}: the file follows the rule now`)
        }
    }
    return stale
}

function gitShow(root, ref, file) {
    try {
        execFileSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{tree}`], { cwd: root, stdio: "ignore" })
    } catch {
        return undefined
    }
    try {
        return execFileSync("git", ["show", `${ref}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    } catch {
        return null
    }
}

export async function run(root, args, { log = console.log, error = console.error } = {}) {
    if (args.length === 2 && args[0] === "--base") {
        const baseText = gitShow(root, args[1], EXCEPTIONS_FILE)
        if (baseText === undefined) {
            error(`eslint-exceptions-check: unknown base "${args[1]}"`)
            return 2
        }
        const current = readFileSync(path.join(root, EXCEPTIONS_FILE), "utf8")
        const { problems } = parseExceptions(current)
        if (problems.length) {
            error(`${EXCEPTIONS_FILE}:\n  ${problems.join("\n  ")}`)
            return 1
        }
        const added = addedEntries(baseText, current)
        if (added.length) {
            error(`${EXCEPTIONS_FILE} only shrinks, but this change adds:\n  ${added.join("\n  ")}`)
            error("New code must follow the folder rules instead (docs/architecture/folder-rules.md). Code that moves keeps no exception: fix it while moving it.")
            return 1
        }
        log(baseText === null ? `The base has no ${EXCEPTIONS_FILE} yet: nothing to compare.` : `${EXCEPTIONS_FILE}: no new entries.`)
        return 0
    }
    if (args.length !== 0) {
        error("usage: node tools/eslint-exceptions-check.mjs [--base <commit>]")
        return 2
    }
    let entries
    try {
        entries = readExceptions(root)
    } catch (e) {
        error(e.message)
        return 1
    }
    const stale = await staleEntries(root, entries)
    if (stale.length) {
        error(`Delete these lines from ${EXCEPTIONS_FILE}:\n  ${stale.join("\n  ")}`)
        return 1
    }
    log(`${EXCEPTIONS_FILE}: ${entries.length} exception(s), all still needed.`)
    return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
    process.exitCode = await run(root, process.argv.slice(2))
}
