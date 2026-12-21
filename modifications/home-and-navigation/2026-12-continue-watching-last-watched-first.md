# Continue watching puts the show you watched last first (#122)

Date: 2026-12
Files: `src/lib/theme-settings.ts`, `src/lib/continue-watching-order.ts`, `src/hooks/use-anime-library-collection.ts`, `src/lib/utils/filtering.ts`, `tests/continue-watching-order.test.ts`

## 2026-12 (Continue watching order)

- **Default order** (`src/lib/theme-settings.ts`): when the server theme sets no *Continue
  watching* order, the row and the home hero use "last watched, newest first" instead of "air
  date, newest first". In production, a profile's Bleach episode 6 (aired 2004), watched last,
  was 6th of 6 cards, off-screen.
- **The list itself** (new `src/lib/continue-watching-order.ts`): one card per show, the order
  and the adult filter moved out of `use-anime-library-collection.ts` into a pure module (with
  the sort that was in `src/lib/utils/filtering.ts`), unchanged otherwise, so it can be tested.
- **Ties** (`continue-watching-order.ts`): in the default order, shows watched at the same time and
  shows never watched go A to Z by title (they came out Z to A), never watched last; before the
  watch history loads, the server's order is kept.
- Tests in `tests/continue-watching-order.test.ts`; doc in `docs/features/home-and-schedule.md`.
