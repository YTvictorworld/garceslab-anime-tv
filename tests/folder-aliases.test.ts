import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import madge from "madge"
import ts from "typescript"

// The folders of the refactor (docs/architecture/overview.md) and their import paths: code in
// src/features, src/shared, src/platform and src/composition is imported as @/features/...,
// @/shared/..., @/platform/... and @/composition/.... The `@/*` path of tsconfig.json covers
// them, and the same paths are read by TypeScript (npm run typecheck), by Metro when it builds
// the webOS bundle (Expo reads tsconfig.json's paths) and by madge (npm run cycles:check,
// through .madgerc's tsConfig). These tests lock that TypeScript and madge resolve each one
// to its folder; the folders hold only a README.md, so nothing is added to the app.

const ROOT = path.join(import.meta.dirname, "..")
const FOLDERS = ["features", "shared", "platform", "composition"]

// What a file in each folder will be imported as, and the file it must resolve to.
const PROBES = [
    { specifier: "@/features/probe", file: "src/features/probe/index.ts" },
    { specifier: "@/shared/probe", file: "src/shared/probe.ts" },
    { specifier: "@/platform/probe/remote", file: "src/platform/probe/remote.ts" },
    { specifier: "@/composition/probe", file: "src/composition/probe.tsx" },
]

test("each folder of the refactor exists with a README.md that links the architecture overview", () => {
    for (const folder of FOLDERS) {
        const readme = path.join(ROOT, "src", folder, "README.md")
        assert.ok(existsSync(readme), `src/${folder}/README.md is missing`)
        const link = /\]\(([^)#]*overview\.md)\)/.exec(readFileSync(readme, "utf8"))?.[1]
        assert.ok(link, `src/${folder}/README.md doesn't link docs/architecture/overview.md`)
        assert.equal(path.resolve(path.dirname(readme), link), path.join(ROOT, "docs", "architecture", "overview.md"))
    }
})

test("TypeScript resolves @/features, @/shared, @/platform and @/composition with tsconfig.json", () => {
    const { config, error } = ts.readConfigFile(path.join(ROOT, "tsconfig.json"), ts.sys.readFile)
    assert.equal(error, undefined)
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT)
    // The probe files don't exist on disk: the host says they do, the rest is the real disk.
    const probes = new Set(PROBES.map(probe => path.join(ROOT, probe.file)))
    const host: ts.ModuleResolutionHost = {
        fileExists: file => probes.has(path.resolve(file)) || ts.sys.fileExists(file),
        readFile: ts.sys.readFile,
        directoryExists: dir => [...probes].some(file => file.startsWith(path.resolve(dir) + path.sep)) || ts.sys.directoryExists(dir),
    }
    for (const probe of PROBES) {
        for (const from of ["app/(app)/route.tsx", "src/lib/old-code.ts", "src/composition/providers.tsx"]) {
            const { resolvedModule } = ts.resolveModuleName(probe.specifier, path.join(ROOT, from), options, host)
            assert.equal(resolvedModule?.resolvedFileName, path.join(ROOT, probe.file), `${probe.specifier} from ${from}`)
        }
    }
})

test("madge follows @/features, @/shared, @/platform and @/composition with tsconfig.json's paths", async () => {
    const tsconfig = JSON.parse(readFileSync(path.join(ROOT, "tsconfig.json"), "utf8")) as { extends: string }
    const madgerc = JSON.parse(readFileSync(path.join(ROOT, ".madgerc"), "utf8")) as { fileExtensions: string[], tsConfig: string }
    const root = mkdtempSync(path.join(tmpdir(), "folder-aliases-"))
    const cwd = process.cwd()
    try {
        // A small project with the repository's tsconfig.json (its `extends` found from the
        // repository, not from the scratch folder): a route that imports one file per folder.
        tsconfig.extends = path.join(ROOT, "node_modules", `${tsconfig.extends}.json`)
        writeFileSync(path.join(root, "tsconfig.json"), JSON.stringify(tsconfig))
        for (const probe of PROBES) {
            mkdirSync(path.dirname(path.join(root, probe.file)), { recursive: true })
            writeFileSync(path.join(root, probe.file), "export const probe = 1\n")
        }
        mkdirSync(path.join(root, "app"))
        const route = PROBES.map((probe, i) => `import { probe as p${i} } from "${probe.specifier}"\n`).join("")
        writeFileSync(path.join(root, "app", "route.tsx"), `${route}export default [${PROBES.map((_, i) => `p${i}`).join(", ")}]\n`)

        // Run as `npm run cycles:check` does: from the project's folder, with .madgerc's
        // settings. madge reads the paths relative to the current folder, not to tsconfig.json.
        process.chdir(root)
        const result = await madge("app", { fileExtensions: madgerc.fileExtensions, tsConfig: madgerc.tsConfig })
        assert.deepEqual(result.warnings().skipped, [])
        assert.deepEqual(result.obj()["route.tsx"].sort(), PROBES.map(probe => `../${probe.file}`).sort())
    } finally {
        process.chdir(cwd)
        rmSync(root, { recursive: true, force: true })
    }
})
