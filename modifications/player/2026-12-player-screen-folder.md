# The player screen moves into the player feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/player/`, `app/(app)/(media)/player.tsx`, `src/lib/player/use-mpv-player.ts`, `src/lib/player/index.ts`, `src/lib/player/kept-direct-stream.ts`, `src/lib/player/playback-coordinator.ts`, `src/lib/player/direct-play-session.ts`, `src/lib/player/web-playback-plan.web.ts`, `src/lib/use-app-time-zone.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`

## 2026-12 (player screen folder, refactor step T-08 e)

- **The player screen** moves with `git mv` from `app/(app)/(media)/player.tsx` to
  `src/features/player/presentation/player-screen.tsx` (`PlayerScreen`); the route only imports
  it from `@/features/player`. The bridge to the video view (`use-mpv-player.ts`) moves to
  `presentation/hooks/`.
- **The screen reaches the server through the player's port:** the watch history it resumes
  from, the server's messages and the viewer session it takes again. Its episode and online
  source types come from the player's source instead of the server's generated types.
- **No import cycles:** the files in `src/lib/` that the screen uses import the feature's
  `contracts/` by relative path instead of its root. `presentation/public.ts` now only exports
  what other code uses (the phone's external player picker and the time format).
- Nothing changes for people using the app. Doc `docs/features/player-code.md`.
