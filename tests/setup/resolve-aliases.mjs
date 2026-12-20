// Lets `node --test` load pure source files that import `@/...` (tsconfig.json's `@/*` -> `src/*`
// path, which TypeScript, Metro and madge already read). Registered by `npm test` with
// `--import`. Only `@/` specifiers are resolved here, to src/ with the extensions Metro tries for
// a plain .ts file; everything else goes to node as before. Platform files (.web.ts) are not
// picked: the tests load the plain modules.
import { registerHooks } from "node:module"
import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const SRC = path.join(import.meta.dirname, "..", "..", "src")
const CANDIDATES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith("@/")) {
            const base = path.join(SRC, specifier.slice(2))
            for (const suffix of CANDIDATES) {
                const file = base + suffix
                if (existsSync(file) && statSync(file).isFile()) {
                    return nextResolve(pathToFileURL(file).href, context)
                }
            }
        }
        return nextResolve(specifier, context)
    },
})
