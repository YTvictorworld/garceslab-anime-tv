# Folder rules of the refactor checked with ESLint (#78)

Date: 2026-12
Files: `eslint.config.mjs`, `tools/eslint-layers.mjs`, `tools/eslint-exceptions-check.mjs`, `tools/eslint-legacy-exceptions.txt`, `package.json`, `package-lock.json`, `.gitignore`, `.github/workflows/webos.yml`, `tests/eslint-layers.test.ts`, `tests/fixtures/eslint-layers/`

## 2026-12 (folder rules)

- **ESLint with only the folder rules** (`eslint.config.mjs`, `tools/eslint-layers.mjs`, ESLint
  and its TypeScript parser as dev dependencies): `npm run lint` checks which folder may import
  which in the structure the refactor moves to (features through their `index.ts`, `shared` and
  `platform` without features, a pure `domain`...). No style rules.
- **Inherited exceptions that only shrink** (`tools/eslint-legacy-exceptions.txt`,
  `tools/eslint-exceptions-check.mjs`): empty at first; a stale entry fails `npm run lint` and
  CI fails a pull request that adds one (`.github/workflows/webos.yml`).
- Tests in `tests/eslint-layers.test.ts` with fixtures in `tests/fixtures/eslint-layers/`; doc
  in `docs/folder-rules.md`.
