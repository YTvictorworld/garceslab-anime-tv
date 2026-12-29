# Rewatching an earlier episode never moves the list progress back

Date: 2026-12
Files: `src/features/player/domain/completion-save-queue.ts`, `src/features/player/infrastructure/completion-save.ts`, `src/features/player/application/use-continuity-sync.ts`, `tests/completion-save-queue.test.ts`

## 2026-12 (episode progress: rewatches keep the progress)

- **Automatic saves checked against the list** (`completion-save-queue.ts`, `completion-save.ts`):
  the automatic "watched" save (credits or 85 %) is marked `auto` and reads the anime's list
  entry before every send, retries included; it is dropped when the list progress is already at
  or past the episode, and not sent blind when the list can't be read. The user's own mark is
  not checked, and turns a queued automatic save of the same episode into an explicit one. The
  same rule as the web player (server PR #387).
- **Offline** (`use-continuity-sync.ts`): the automatic save is skipped when the list the
  episode opened with already has the episode.
- Tests in `tests/completion-save-queue.test.ts`; doc in `docs/features/episode-progress.md`.
