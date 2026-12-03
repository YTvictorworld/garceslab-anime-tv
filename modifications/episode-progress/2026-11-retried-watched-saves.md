# Watched saves retried until the server confirms them (#48)

Date: 2026-11
Files: `src/lib/player/completion-save-queue.ts`, `src/lib/player/completion-save.ts`, `src/lib/player/use-continuity-sync.ts`, `app/(app)/_layout.tsx`, `tests/completion-save-queue.test.ts`

## 2026-11 (episode progress: retried "watched" saves)

- **Completion save queue** (`src/lib/player/completion-save-queue.ts`, `completion-save.ts`,
  `src/lib/player/use-continuity-sync.ts`, mounted in `app/(app)/_layout.tsx`): the 85 %
  "watched" save counts as done only after the server confirms it. A failed save is retried
  with backoff, again when the player is left or the app goes to the background, and on the
  next start from a queue persisted per server and profile; one request at a time per episode.
- Tests in `tests/completion-save-queue.test.ts`; doc in `docs/episode-progress.md`.
