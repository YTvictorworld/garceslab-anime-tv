# Saving progress and marking watched move into the player feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/player/`, `src/lib/player/use-continuity-sync.ts`, `src/lib/player/completion-save.ts`, `src/lib/player/index.ts`, `app/(app)/_layout.tsx`, `app/(app)/(media)/player.tsx`, `src/components/features/player/hooks/use-mark-watched-prompt.ts`

## 2026-12 (player application folder, refactor step T-08 c)

- **Saving progress and marking watched** (`useContinuitySync`) moves with `git mv` to
  `src/features/player/application/use-continuity-sync.ts`. It reaches the server through the
  player's port: the same server hooks (watch history, list progress, viewer session), this
  TV's client id, the app state and the completion saves, implemented in
  `infrastructure/player-api.ts`.
- **The completion saves** (`completion-save.ts`, the queue wired to storage, the server and the
  profile session) move with `git mv` to `infrastructure/`; the signed-in layout mounts their
  service through the port (`useCompletionSaveService`).
- **`contracts/hooks.ts`** gives other code the player's hooks: opening the player, its server
  events, progress saving and the completion service.
- Nothing changes for people using the app. Doc `docs/features/player-code.md`.
