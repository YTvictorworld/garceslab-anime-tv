# The refactor's new code folders and their import paths (#PRNUM)

Date: 2026-12
Files: `src/features/README.md`, `src/shared/README.md`, `src/platform/README.md`, `src/composition/README.md`, `tools/eslint-layers.mjs`, `tools/eslint-legacy-exceptions.txt`, `tests/folder-aliases.test.ts`, `tests/madge.d.ts`, `tests/fixtures/eslint-layers/`, `docs/architecture/overview.md`, `docs/architecture/folder-rules.md`, `docs/development/code-checks.md`

## 2026-12 (refactor folder skeleton)

- **The refactor's folders** (`src/features`, `src/shared`, `src/platform`, `src/composition`):
  created empty, each with a `README.md` that says what goes there and links the architecture
  overview. No app code moves; the webOS bundle is byte for byte the same.
- **Import paths** (`@/features/...`, `@/shared/...`, `@/platform/...`, `@/composition/...`):
  they come from the existing `@/*` path of `tsconfig.json`, which TypeScript, Metro and madge
  all read, so `tsconfig.json` doesn't change. `tests/folder-aliases.test.ts` locks that
  TypeScript and madge resolve each folder, and that each folder has its `README.md`.
- **Folder rule for a feature's root** (`tools/eslint-layers.mjs`, rule
  `layers/feature-index-imports`): the files at the root of `src/features/<name>/` (its
  `index.ts`) only re-export `contracts/` and the screens, so they may not import `@/api`,
  `@/platform`, `@/parked`, `domain/`, `application/` or `infrastructure/`. Before, no rule
  covered those files. Fixtures in `tests/fixtures/eslint-layers/`; the list of inherited
  exceptions stays empty.
- Docs: `docs/architecture/overview.md` (the folders exist; import paths),
  `docs/architecture/folder-rules.md` (the new rule) and `docs/development/code-checks.md`
  (madge reads the `@/` paths from the folder it runs in).
