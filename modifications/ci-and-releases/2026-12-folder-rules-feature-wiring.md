# Folder rules for wiring a feature's data into it (#96)

Date: 2026-12
Files: `tools/eslint-layers.mjs`, `tests/fixtures/eslint-layers/`, `src/composition/README.md`, `src/features/README.md`, `docs/architecture/folder-rules.md`, `docs/architecture/overview.md`, `docs/features/episode-tags.md`, `CONTRIBUTING.md`, `AGENTS.md`, `.github/pull_request_template.md`

## 2026-12 (folder rules for feature wiring)

- **Who wires a feature's `infrastructure/`** (`tools/eslint-layers.mjs`): the new rule
  `layers/providers-imports` lets `src/composition/providers/` import a feature's
  `infrastructure/` and `application/` (and nothing else inside it), and `layers/feature-root`
  skips that folder; the rest of `src/composition/` still imports features by their root.
- **`infrastructure/`** may import, of its feature's `application/`, only `ports.ts` (the port
  it implements); `@/api` and its `domain/` stay allowed. **`application/`** keeps React and
  React Query allowed (its data hooks), and still may not import React Native, `@/api` or
  `infrastructure/`. **A feature's root** may re-export `presentation/public.ts`.
- Fixtures in `tests/fixtures/eslint-layers/` for each new allowance and each case still
  forbidden. Docs: `src/composition/README.md` (`providers/` + `tabs/`, and the rule in plain
  words), the folder rules page and the architecture overview. No app code changes.
- **A review rule for a feature's root** (`CONTRIBUTING.md`, `AGENTS.md`, the PR template's
  Self-review section): for each feature touched, its `index.ts` re-exports only `contracts/`,
  screens and `presentation/public.ts`. Checked by hand, because screens have no fixed name.
