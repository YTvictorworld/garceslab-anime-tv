# Seasons row on the anime page (#49)

Date: 2026-11
Files: `src/components/tv/tv-anime-entry-screen.tsx`, `src/components/tv/tv-seasons-row.tsx`, `src/api/hooks/anime-franchise.hooks.ts`, `src/lib/anime-seasons/franchise.ts`, `src/atoms/anime-entry.atoms.ts`, `tests/anime-seasons.test.ts`

## 2026-11 (seasons row)

- **Seasons row on the anime page** (`src/components/tv/tv-anime-entry-screen.tsx`, new
  `tv-seasons-row.tsx`, `src/api/hooks/anime-franchise.hooks.ts`,
  `src/lib/anime-seasons/franchise.ts`, `src/atoms/anime-entry.atoms.ts`): the franchise's
  seasons (AniList PREQUEL/SEQUEL chain, walked lazily through the server's media details with
  depth and request caps), movies, OVAs and specials, with the profile's list status and
  progress. OK replaces the page with the chosen entry's, on the same tab, focused on it in the
  row; the tab bar no longer takes focus on such a page.
- Tests in `tests/anime-seasons.test.ts`; doc in `docs/seasons.md`.
