# The Anime tab's search finds any anime, and shows the status of the ones in your lists

Date: 2026-12
Files: `app/(app)/(tabs)/(library)/search.tsx`, `src/features/search/`, `src/features/my-lists/`, `src/composition/providers/my-lists-provider.tsx`, `app/_layout.tsx`, `src/components/tv/tv-media-grid.tsx`, `src/components/tv/tv-media-card.tsx`, `src/components/tv/tv-library-screen.tsx`, `tests/search-anime-tab.test.ts`, `tests/my-lists-status.test.ts`

## 2026-12 (one search screen, issue #76)

- **One search screen** (`app/(app)/(tabs)/(library)/search.tsx`): the Anime tab's round search
  button opens the same screen as Discover › Search anime, which searches the whole AniList
  catalogue. The library-only screen (`src/features/search/presentation/tv-library-search-screen.tsx`),
  which filtered the server's library on the TV and so found almost nothing on a
  streaming-only install, is removed. The button's spoken label is now "Search anime".
- **Your list status on each result** (`src/features/search/presentation/tv-search-screen.tsx`,
  `domain/result-labels.ts`): titles in the profile's AniList lists show "Watching · Ep 53",
  "Planning", "Completed"... under the title, in lilac, before the year and format
  (`TVMediaGrid`'s new `captionById`, `TVMediaCard`'s new `caption`; also read by Audio Guidance).
- **The start of the my-lists feature** (`src/features/my-lists/`): "is this anime in my
  lists?" as a `mediaId → status` map of the raw collection (`useListStatusById`, the same React
  Query entry as the My Lists screen) and its label (`listStatusLabel`), with a port, the server
  implementation and a provider (`src/composition/providers/my-lists-provider.tsx`).
- Tests in `tests/search-anime-tab.test.ts` and `tests/my-lists-status.test.ts`; docs in
  `docs/features/remote-and-navigation.md`, `docs/features/home-and-schedule.md` and
  `webos/README.md`.
