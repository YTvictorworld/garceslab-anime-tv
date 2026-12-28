# Subtitle and audio languages, skip filler and time zone are shared with the web

Date: 2026-12
Files: `src/features/player/domain/player-prefs-sync.ts`, `src/lib/player/player-prefs-remote.ts`, `src/features/player/contracts/index.ts`, `tests/player-prefs-sync.test.ts`

## 2026-12 (profiles: shared player preferences, server #393)

- **Shared section** (`player-prefs-sync.ts`, `player-prefs-remote.ts`): on a server that answers
  `shared` in `GET /api/v1/profiles/me/player-prefs`, the subtitle and audio languages, *Skip
  filler and recaps* and the time zone are read from it (the `tv` copy when one is missing) and
  saved with `PATCH {"shared": {...}}`; the TV's other preferences stay in `tv`. Older servers keep
  everything in `tv`.
- Tests in `tests/player-prefs-sync.test.ts`; doc in `docs/features/profiles.md`.
