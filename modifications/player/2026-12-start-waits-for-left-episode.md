# "Retry via server" no longer spins forever

Date: 2026-12
Files: `src/shared/utils/start-gate.ts`, `src/features/player/application/use-continuity-sync.ts`, `src/features/player/application/ports.ts`, `src/features/player/infrastructure/player-api.ts`, `src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts`, `src/features/stream-start/presentation/player-next-stream.tsx`, `tests/start-gate.test.ts`

## 2026-12 (player: a start waits for the episode just left)

- **Start gate** (new `start-gate.ts`, `use-continuity-sync.ts`, `player-api.ts`,
  `use-torrent-stream-controller.ts`): the viewer session the player ends when it leaves an
  episode is held; a debrid start waits for it (at most 5 s), so the server no longer cancels a
  start of the same episode with the old session.
- **Silent start** (`player-next-stream.tsx`): a start that hears nothing from the server for 90 s
  fails with a message instead of spinning.
- Tests in `tests/start-gate.test.ts`; doc in `docs/features/stream-start-code.md`.
