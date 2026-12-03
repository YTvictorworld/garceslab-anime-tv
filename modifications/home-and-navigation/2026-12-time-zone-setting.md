# Time zone setting for the schedule and airing times (#62)

Date: 2026-12
Files: `src/components/tv/tv-settings-screen.tsx`, `src/components/tv/tv-time-zone-screen.tsx`, `app/(app)/tv-time-zone.tsx`, `src/lib/time-zone.ts`, `src/lib/use-app-time-zone.ts`, `src/components/tv/tv-continue-card.tsx`, `src/components/tv/tv-schedule-screen.tsx`, `app/(app)/(media)/player.tsx`, `src/lib/player/player-preferences.ts`, `src/lib/player/player-prefs-sync.ts`, `src/api/generated/types.ts`, `tests/time-zone.test.ts`, `tests/player-prefs-sync.test.ts`

## 2026-12 (time zone setting)

- **Settings → General → Time zone** (`src/components/tv/tv-settings-screen.tsx`, new
  `tv-time-zone-screen.tsx` and route `app/(app)/tv-time-zone.tsx`): *Automatic* (the TV's
  zone, shown with its offset) or a zone from a list (suggested zones, then by region).
- **One time zone for every time** (new `src/lib/time-zone.ts` and `use-app-time-zone.ts`):
  the profile's choice, then the build option `EXPO_PUBLIC_TV_TIME_ZONE`, then the TV's zone;
  unknown zones are skipped. It replaces the build-option constants in `tv-continue-card.tsx`,
  `tv-schedule-screen.tsx` and `app/(app)/(media)/player.tsx` (the Up next airing note).
- **Player preferences** (`src/lib/player/player-preferences.ts`, `player-prefs-sync.ts`,
  `src/api/generated/types.ts`): a synced `timeZone` preference, saved in a request of its own
  for older servers; the player screen's preference hook saves only the keys it changes, so its
  copy never undoes a change saved elsewhere.
- Tests in `tests/time-zone.test.ts` and `tests/player-prefs-sync.test.ts`; docs in
  `docs/home-and-schedule.md`, `docs/profiles.md`, `docs/episode-tags.md`,
  `docs/building-webos.md` and `webos/README.md`.
