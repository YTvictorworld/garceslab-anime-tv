# Docs grouped by topic, with a generated index and a link check (#87)

Date: 2026-12
Files: `docs/`, `tools/docs-index.mjs`, `tools/links-check.mjs`, `tests/docs-index.test.ts`, `tests/links-check.test.ts`, `package.json`, `.gitignore`, `.github/workflows/webos.yml`, `.github/pull_request_template.md`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `webos/README.md`, `modifications/README.md`

## 2026-12 (docs grouped by topic)

- **Topic folders** (`docs/`): the pages moved with `git mv` into `getting-started/`,
  `features/`, `architecture/`, `development/` and `releases/`; screenshots stay in
  `docs/images/`. Each page starts with its title and a `<!-- summary: ... -->` line, and the
  tables of `docs/README.md` are generated from them (`tools/docs-index.mjs`, `npm run
  docs:index`); `npm run docs:check` fails in CI when a table is stale or a page has no header
  or sits outside a topic folder.
- **Link check** (`tools/links-check.mjs`, `npm run links:check`, run by CI): a relative link in
  a Markdown file that points to a file that doesn't exist fails the build. Heading anchors are
  not checked yet.
- **Links and paths fixed** after the move, in the docs, `README.md`, `CONTRIBUTING.md`,
  `AGENTS.md`, `webos/README.md`, the PR template, workflows, scripts and code comments that
  name a docs page; links to the server's docs follow its own move to topic folders.
- Tests in `tests/docs-index.test.ts` and `tests/links-check.test.ts`; doc in `docs/README.md`
  ("Adding or moving a page") and `CONTRIBUTING.md` ("Docs pages").
