# Web-like look on the TV: anime page backdrop, card gradients and the Releasing badge

Date: 2026-11
Files: `src/lib/tv/visual-flags.ts`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/components/tv/tv-media-card.tsx`, `src/components/tv/tv-episode-card.tsx`, `src/components/tv/tv-releasing-badge.tsx`, `src/components/tv/tv-section-header.tsx`, `src/components/tv/tv-shelf.tsx`, `src/components/tv/tv-hero-carousel.tsx`, `tests/tv-visual-flags.test.ts`

## 2026-11 (web-like look and the Releasing badge)

Merge of `feature/tv-visual` on 2026-11-24 (merge `81a2113`, no PR). The same merge brought the
Schedule tab and the side-by-side test build, each in its own entry.

- **A switch per effect** (`src/lib/tv/visual-flags.ts`): every effect below reads one flag
  (`animeBackdrop`, `ambientBackdrop`, `cardGradients`, `releasingBadge`, `typography`, and
  `scheduleTab` and `scheduleDayArt` for the Schedule), all on by default, so any of them can
  be turned off alone if the TV stutters. A build turns effects off with
  `EXPO_PUBLIC_TV_VISUAL_OFF` (comma-separated names, or `all` for the earlier look). None of
  them uses CSS blur, `backdrop-filter` or shadows on cards.
- **Anime page backdrop** (`src/components/tv/tv-anime-entry-screen.tsx`): the web entry page's
  tall banner, faded by left, top and bottom gradients, a web-like title, and the Releasing
  status beside the date. On webOS the cover, upscaled from AniList's small size, tints the
  whole page from a layer that doesn't scroll, and the banner fades into it through a CSS mask.
  The cover and the banner fallback use AniList's large size instead of extraLarge. Focus, tabs
  and buttons are unchanged.
- **Cards and the Releasing badge** (`src/components/tv/tv-media-card.tsx`,
  `tv-episode-card.tsx`, new `tv-releasing-badge.tsx`): poster cards get the web's bottom
  gradient and its signal-tower badge for anime that are airing (lilac) or not yet released
  (grey); episode cards a deeper bottom gradient and a short top shade behind the corner chips.
  Loading, lock and tag pill layers still draw on top.
- **Titles and spacing** (`src/components/tv/tv-section-header.tsx`, `tv-shelf.tsx`,
  `tv-hero-carousel.tsx`): row titles with tighter letter spacing and a count pill, closer to
  their row, on Home, Discover and My Lists; tighter hero title spacing; card titles and meta
  lines follow the `typography` flag.
- Tests in `tests/tv-visual-flags.test.ts`; doc in `webos/README.md` (later
  `docs/home-and-schedule.md`).
