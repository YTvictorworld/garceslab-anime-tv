# The TV gets lighter: CPU and memory measurement (#122, refactor step T-13)

Date: 2026-12
Files: `src/shared/ui/tv-lazy-image.tsx`, `src/composition/tabs`, `app/(app)/(tabs)/_layout.tsx`, `src/components/tv/tv-screen-transition.tsx`, `tests/tabs-composition.test.ts`, `docs/features/remote-and-navigation.md`, `tools/tv-perf.sh`, `tests/tv-perf.test.ts`, `tests/fixtures/tv-perf/snapshot.txt`, `docs/development/testing-on-tv.md`

## 2026-12 (T-13 a: measuring CPU and memory on the TV)

- **`tools/tv-perf.sh`** reads `/proc` on the TV (through `ares-novacom` in developer mode, or
  `ssh`) twice, 3 s apart: the RSS and CPU of the WebAppMgr renderer that runs the app (the GA
  Test app by default), and the TV's free and available memory and swap in use; at rest and,
  with `--action`, while doing something with the remote. Tab-separated results for the PR.
- No baseline is measured yet: the maintainer runs it on GA Test (how, in
  `docs/development/testing-on-tv.md`, "Measuring CPU and memory").
- Tests parse a saved snapshot and run the command on the computer itself, never on a TV.

## 2026-12 (T-13 b: the tab structure in src/composition/tabs)

- The tab layout moved from `app/(app)/(tabs)/_layout.tsx` (which now only imports it) to
  `src/composition/tabs/`, with the tab list and the TV's tab options in `tab-config.ts`
  (`lazy`, the navigator's default, written out). Tabs mount on first visit and stay mounted,
  as before.
- Each TV tab's mount and unmount is written to the debug log, so a TV test can tell whether
  switching tabs rebuilds them (#63).
- Hidden tabs are not frozen: the available ways re-run the hidden tab's effects and, with
  `activityEnabled`, hide tabs under pushed pages, which can only be judged on a TV
  (`docs/features/remote-and-navigation.md`, "Tabs").

## 2026-12 (T-13 c: long lists and card images)

- Every TV row and grid was checked: the rows and grids are already virtualised (`FlatList`)
  and their card images already load only near the screen. The lazy card image moved unchanged
  from `src/components/tv/tv-lazy-image.tsx` to `src/shared/ui/tv-lazy-image.tsx`, so every
  feature uses the same one.
- The column of rows on home, Discover and My Lists stays a plain list: the remote's Down arrow
  needs the next row on the page (`docs/features/remote-and-navigation.md`, "Long lists and
  card images").
