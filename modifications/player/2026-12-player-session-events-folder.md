# The player's server events move into the player feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/player/`, `src/lib/player/session.ts`, `src/lib/player/session-state.ts`, `src/lib/player/index.ts`, `src/composition/providers/player-provider.tsx`, `app/_layout.tsx`, `app/(app)/_layout.tsx`, `app/(app)/(media)/player.tsx`, `src/lib/player/playback-coordinator.ts`, `src/lib/player/use-mpv-player.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/tv/tv-stream-telemetry.tsx`, `tests/no-mpvprism.test.ts`

## 2026-12 (player session split, refactor step T-08 b)

- **The server's playback and stream events** (`src/lib/player/session.ts`, the WebSocket
  listener) move with `git mv` to `src/features/player/infrastructure/session.ts`. The
  signed-in layout mounts it through the player's port (`usePlayerEventListener`), which
  `src/composition/providers/player-provider.tsx` (mounted by `app/_layout.tsx`) fills.
- **Opening and closing the player** (start a source, reopen the kept stream, clear the
  session) move to `application/playback-session.ts`.
- **The session state** (the atoms of what plays and how a stream start is going) moves to
  `src/lib/player/session-state.ts`, outside the feature: it is built from the server's types
  and most of it belongs to the stream start (refactor step T-09).
- Nothing changes for people using the app; `tests/no-mpvprism.test.ts` reads the session's new
  path. Doc `docs/features/player-code.md`.
