# Schedule tab on the TV: the web's release calendar as a week grid

Date: 2026-11
Files: `src/components/tv/tv-schedule-screen.tsx`, `src/lib/tv/schedule-days.ts`, `app/(app)/(tabs)/schedule/index.tsx`, `src/components/tv/tv-nav-bar.tsx`, `src/lib/tv/visual-flags.ts`, `tests/tv-schedule-days.test.ts`

## 2026-11 (Schedule tab and calendar)

Merge of `feature/tv-visual` on 2026-11-24 (merge `81a2113`, no PR).

- **Schedule tab** (`src/components/tv/tv-nav-bar.tsx`, `app/(app)/(tabs)/schedule/index.tsx`,
  new `src/components/tv/tv-schedule-screen.tsx`): the TV nav bar gets a *Schedule* tab (the
  `scheduleTab` flag); the TV opens its own remote-friendly screen there, and the phone's
  schedule screen is unchanged.
- **Week calendar** (`src/components/tv/tv-schedule-screen.tsx`, `src/lib/tv/schedule-days.ts`):
  like the web's release calendar, but a week rather than a month so the items stay legible at
  TV distance. Seven day columns from Monday, today outlined in lilac, each day listing the
  episodes of anime on the profile's lists with a small cover, the airing time in the TV's
  time zone (or `EXPO_PUBLIC_TV_TIME_ZONE`), the title, the episode and whether it has aired or
  been watched. Buttons move to the previous and next weeks (up to four either way). The list
  comes from the server's schedule for the profile; a server without it, or a failed request,
  falls back to each list anime's next episode from the collection.
- **Focus and scrolling:** focus starts on the next episode to air; empty days are skipped; OK
  opens the anime and Back returns focus to its episode. The header stays under the nav bar
  and only the grid scrolls, and only when a day has more episodes than fit; columns end a
  little after the busiest day's episodes.
- **Day art** (the `scheduleDayArt` flag): the first episode's cover, dim, behind each day
  column, fading out towards its bottom (a CSS mask painted once on webOS).
- Tests in `tests/tv-schedule-days.test.ts`; doc in `webos/README.md` (later
  `docs/home-and-schedule.md`). The time zone setting came later (#62).
