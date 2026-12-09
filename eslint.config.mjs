// ESLint checks only the folder rules of the refactor (docs/architecture/folder-rules.md): no style rules.
// The rules and the exceptions list are in tools/eslint-layers.mjs and
// tools/eslint-legacy-exceptions.txt.
import { layerConfig, readExceptions } from "./tools/eslint-layers.mjs"

export default layerConfig(readExceptions(import.meta.dirname))
