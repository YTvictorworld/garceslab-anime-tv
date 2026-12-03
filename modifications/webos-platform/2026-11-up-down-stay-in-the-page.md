# Up and Down stay in the page, and the page scrolls back to the top

Date: 2026-11
Files: `src/lib/webos/spatial-navigation.ts`, `src/lib/webos/reveal-span.ts`, `tests/reveal-span.test.ts`

## 2026-11 (Up/Down in the page and scroll to the top)

Merge of `feature/tv-ux-fixes` on 2026-11-24 (merge `83353cc`, no PR).

- **Up and Down prefer the page** (`src/lib/webos/spatial-navigation.ts`): Up from a row whose
  row above had scrolled out of sight went to the floating nav bar (or the home search)
  instead, since that was nearer on screen. Up and Down now prefer elements in the page that
  scrolls.
- **Back to the top** (`src/lib/webos/reveal-span.ts`, `spatial-navigation.ts`): coming back up
  into the hero only scrolled far enough to show its button, leaving the page part way down.
  Focusing anything that fits on the first screen now scrolls the page to 0 (`revealSpan`).
- Tests in `tests/reveal-span.test.ts`.
