# The player's controls and panels move into the player feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/player/`, `src/components/tv/tv-player-*.tsx`, `src/components/tv/tv-up-next-card.tsx`, `src/components/tv/tv-mark-watched-card.tsx`, `src/components/tv/tv-stream-telemetry.tsx`, `src/components/tv/use-tv-scrub.ts`, `src/components/tv/tv-player-exit.ts`, `src/components/tv/index.ts`, `src/components/features/player/`, `src/lib/player/player-preferences.ts`, `src/composition/providers/player-provider.tsx`, `app/(app)/(media)/player.tsx`, `app/(app)/(tabs)/(profile)/index.tsx`

## 2026-12 (player presentation folder, refactor step T-08 d)

- **The TV controls and panels** (control bar, side panels, dialogs, the Up next and "Mark as
  watched?" cards, the torrent stats line, scrubbing, the exit animation) and **the phone
  player's pieces** (`src/components/features/player/`, with its hooks) move with `git mv` to
  `src/features/player/presentation/`, exported by `presentation/public.ts` for the player
  route and the Profile tab.
- **The player's preferences** (`player-preferences.ts`) move to `application/`. The server
  events read the external player setting through what the provider passes in.
- **The player's eye** saves the list progress through the player's port, with the anime page's
  episode actions' save, connected by `src/composition/providers/player-provider.tsx`.
- The two panels use the episode and online source types of the player's source instead of the
  server's generated types. Nothing changes for people using the app. Doc
  `docs/features/player-code.md`.
