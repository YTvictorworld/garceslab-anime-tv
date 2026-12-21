# The stream start's rules move into their own feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/stream-start/`, `src/lib/player/stream-start.ts`, `src/lib/player/stream-start-steps.ts`, `src/components/features/torrentstream/file-chooser-state.ts`, `src/lib/server-errors.ts`, `src/shared/utils/server-errors.ts`, `tests/setup/resolve-aliases.mjs`, `package.json`, `src/api/client/requests.ts`, `src/api/components/websocket-event-router.ts`, `src/api/components/use-resync-on-reconnect.ts`, `src/features/player/infrastructure/session.ts`, `src/features/player/presentation/player-screen.tsx`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/tv/tv-torrent-stream-picker-drawer.tsx`, `src/components/tv/tv-continue-stream-starter.tsx`

## 2026-12 (stream start rules, refactor step T-09, first part)

- **`src/features/stream-start/domain/`** gets, with `git mv`, which start is current and what a
  late answer does (`stream-start.ts`, #120), the plain step names (`stream-start-steps.ts`) and
  the file chooser's messages (`file-chooser-state.ts`). Other code imports them through
  `@/features/stream-start`.
- **`src/shared/utils/server-errors.ts`** (moved from `src/lib`): the server's error fields and
  the service-name filter, used by the API client, the WebSocket events, the player and the
  stream start.
- **`npm test`** registers `tests/setup/resolve-aliases.mjs`, so a pure file loaded by a test can
  import `@/...` paths (docs/development/code-checks.md).
- Nothing changes for people using the app; the tests only change their import paths. Doc
  `docs/features/stream-start-code.md`.
