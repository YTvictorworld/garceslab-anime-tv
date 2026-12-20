# The player's rules move into the player feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/player/`, `src/lib/player/`, `src/lib/player/player-prefs-remote.ts`, `app/(app)/(media)/player.tsx`, `src/components/features/player/`, `src/components/tv/`, `tests/`

## 2026-12 (player domain folder, refactor step T-08 a)

- **The player's pure rules** move with `git mv` from `src/lib/player/` to
  `src/features/player/domain/`: chapter types, the completion save queue, the kept stream,
  mark watched and the watched eye, the online proxy, the player preferences sync, the resume
  position, scrubbing, the torrent stats line, the subtitle defaults, track matching, up next
  and its countdown. Other code imports them from `@/features/player` (its `contracts/`).
- **No server types in the rules:** the resume position, the torrent stats line and the
  preferences sync declare their own copies of the fields they read (`WatchHistory`,
  `TorrentStatus`, `TVPlayerPrefs`); `player-prefs-remote.ts` checks that the preferences copy
  has the server's keys. The resume position's functions keep the same names and parameters.
- Nothing changes for people using the app; the tests only change their import paths. Doc
  `docs/features/player-code.md`.
