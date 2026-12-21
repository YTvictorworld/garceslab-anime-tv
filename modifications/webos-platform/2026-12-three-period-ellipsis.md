# Texts end with three periods instead of the ellipsis glyph (#122)

Date: 2026-12
Files: `app/(app)/(tabs)/discover/search.tsx`, `src/components/`, `src/features/`, `src/features/stream-start/domain/stream-start-steps.ts`, `tests/no-ellipsis-glyph.test.ts`

## 2026-12 (three-period ellipsis)

- **Texts** (`app/`, `src/`): every text the app shows ("Searching for a release...",
  "Saving...", "Installing...", the diagnostics placeholders) uses three periods instead of the
  one-character ellipsis "…" (U+2026), which webOS draws vertically centred with the app's font.
  This includes the texts that came from Seanime Tenji.
- **Server step texts** (`stream-start-steps.ts`): a step text the server sends with the glyph
  (the language wait) is shown with three periods.
- `tests/no-ellipsis-glyph.test.ts` parses `app/` and `src/` and fails on the glyph in a string
  or JSX text; doc in `docs/development/code-checks.md`.
