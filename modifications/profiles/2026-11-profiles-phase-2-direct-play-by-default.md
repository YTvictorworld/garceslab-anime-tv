# Up to three TVs watching at once: debrid streams play directly by default (profiles, phase 2)

Date: 2026-11
Files: `src/lib/player/direct-play-policy.ts`, `src/lib/player/direct-play-mode.ts`, `src/lib/player/direct-play-session.ts`, `src/lib/player/direct-play-diagnostics.ts`, `src/lib/player/session.ts`, `app/(app)/(media)/player.tsx`, `src/components/tv/tv-direct-play-diagnostics.tsx`, `src/api/client/requests.ts`, `src/api/hooks/playback_manager.hooks.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/lib/player/use-continuity-sync.ts`, `src/lib/profile/profile-errors.ts`, `src/api/generated`, `tests/direct-play-production.test.ts`

## 2026-11 (profiles, phase 2: up to three viewers with direct play)

Merge of `feature/phase2` on 2026-11-24 (no PR). The server side (viewer sessions, "Now
watching", the limit of three) is in the server's `docs/features/phase2-direct-play.md`.

- **Direct play by default** (`src/lib/player/direct-play-mode.ts`,
  `direct-play-session.ts`, `app/(app)/(media)/player.tsx`): on webOS, debrid streams play
  directly in every build, with the MKV subtitle reader, paced reads and service fallback of
  phase 1.5. `EXPO_PUBLIC_DIRECT_PLAY=0` turns it off. Torrent streams, library files and
  online streams are unchanged. A non-MKV file plays directly without file subtitles.
- **Quiet fallbacks** (`src/lib/player/direct-play-policy.ts`): a link the TV can't play, or a
  header it can't read, starts the same release once through the server ("Playing through the
  server instead."); subtitles failing part way only say so; a later video failure shows the
  error screen with *Retry via server*. The diagnostics stay behind Playback stats; the test
  build (`directtest` app id) keeps the loud dialog.
- **Viewing slot ended by the server:** when the server ends this TV's viewer session while it
  plays (Stop in Settings, the profile watching on another device, the profile deleted), the
  player closes with a message; a slot that lapsed (idle, websocket gap) is taken again
  quietly.
- **All slots in use** (`src/lib/profile/profile-errors.ts`, `src/api/client/requests.ts`):
  the server's `LANES_FULL` reads "All 3 viewing slots are in use (Ana, Bob and Carl). Try
  again when someone stops watching." on the episode card and in toasts; error codes with a
  detail after ":" are mapped.
- **Tracking per episode** (`src/api/hooks/playback_manager.hooks.ts`,
  `use-torrent-stream-controller.ts`, `src/lib/player/use-continuity-sync.ts`): manual
  tracking is cancelled with the episode it was for, so a late cancel of the previous episode
  keeps the next one's viewer session.
- **API types** for the viewer sessions endpoints (`src/api/generated`).
- Tests in `tests/direct-play-production.test.ts`; doc in `webos/README.md` (later
  `docs/direct-play.md`).
