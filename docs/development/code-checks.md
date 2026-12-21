# Code checks: types, import cycles and texts
<!-- summary: The typecheck, the import-cycle check and the ellipsis-glyph test CI runs on every pull request, and how to fix what they report -->

Besides the unit tests, CI (the *Tests and webOS .ipk* job in
[`.github/workflows/webos.yml`](../../.github/workflows/webos.yml)) runs two checks on every pull
request. Both must pass; there is no list of known errors.

```sh
npm run typecheck      # tsc --noEmit -p .
npm run cycles:check   # madge --circular app src modules
```

## Typecheck

`npm run typecheck` runs the TypeScript compiler without writing files, with `tsconfig.json`.
It reports every type error in the `.ts` and `.tsx` files the config includes (`app/`, `src/`,
`modules/`, `tests/` and the rest of the repository).

`index.d.ts` references `expo/types`, Expo's global declarations (CSS imports such as
`import "../global.css"`, `process.env.EXPO_PUBLIC_*`). Expo also writes that reference to
`expo-env.d.ts` when the dev server starts, but that file is not committed, so CI would not see
it.

## Import cycles

`npm run cycles:check` runs [madge](https://github.com/pahen/madge) over `app/`, `src/` and
`modules/` with the settings in `.madgerc` (`.ts` and `.tsx` files, the `@/` paths of
`tsconfig.json`). It fails when files import each other, directly or through other files. A
type-only import (`import type`) counts too: it is gone at runtime, but it still ties the two
files together.

How to fix a cycle without changing what the code does:

- **A file imports the `index.ts` of its own folder** (`@/lib/player`, `@/components/tv`)
  while that `index.ts` re-exports it: import from the file that defines the name instead
  (`@/lib/player/session`, `@/components/tv/tv-focus`).
- **Two files need each other's types**: move the shared type to a small file of its own that
  both import (for example `src/lib/player/direct-stream-session.ts`).

madge reads the `@/` paths of `tsconfig.json` relative to the folder it runs from, so run it
from the repository's root (as `npm run cycles:check` does); from another folder, `@/` imports
are skipped instead of followed.

Limit: madge doesn't pick platform files. An import of `./foo` is followed to `foo.ts`, not to
`foo.web.ts` or `foo.native.ts`; those files are still checked for their own imports.

`tests/import-cycles.test.ts` locks that the settings find cycles (`.ts` and `.tsx`, type-only
imports, an `index.ts` imported by a file it re-exports). `tests/folder-aliases.test.ts` locks
that madge and TypeScript follow the `@/` paths into the refactor's folders
([Import paths](../architecture/overview.md#import-paths)).

## Unit tests and `@/` paths

`npm test` runs `node --test` on `tests/*.test.ts`, with node's own TypeScript type stripping.
Node doesn't read `tsconfig.json`, so `npm test` registers a small resolve hook,
`tests/setup/resolve-aliases.mjs` (`--import`): it resolves `@/...` to `src/...` (trying `.ts`,
`.tsx` and `index.ts`, like a plain import), and leaves every other import to node. A pure file
that a test loads directly may then import shared code with its `@/` path, for example a
feature's `domain/` importing `@/shared/utils/server-errors` (relative paths can't leave a
feature, see the [folder rules](../architecture/folder-rules.md)). Platform files (`.web.ts`) are
not picked; the tests load the plain modules. It needs Node 22.15 or later (`registerHooks`), which
CI's Node 22 has.

## No ellipsis glyph in the app's texts

On the webOS TV the one-character ellipsis "…" (U+2026) is drawn vertically centred with the
app's font, so "Searching for a release…" shows the dots in the middle of the line. Every text the
app shows uses three periods instead ("Searching for a release..."). `tests/no-ellipsis-glyph.test.ts`
keeps it that way: it parses every `.ts` and `.tsx` file under `app/` and `src/` (the generated
API files left out) with the TypeScript compiler and fails on a string literal, template text or
JSX text that holds the glyph, written as-is or as `…`. Comments, docs, regular expressions
and test names may still use it. Step texts the server sends with the glyph get three periods
when the stream-start screens show them.
