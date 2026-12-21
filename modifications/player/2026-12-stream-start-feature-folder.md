# The stream start's controller and screens move into its feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/stream-start/`, `src/composition/providers/stream-start-provider.tsx`, `app/_layout.tsx`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/features/torrentstream/use-playable-auto-release.ts`, `src/components/features/media/server-download-modal.tsx`, `src/components/features/torrentstream/`, `src/components/tv/tv-continue-stream-starter.tsx`, `src/components/tv/tv-torrent-stream-picker-drawer.tsx`, `tests/stream-start-port-types.test.ts`

## 2026-12 (stream start, refactor step T-09, rest)

- **A port to the server:** `src/features/stream-start/application/ports.ts` declares what the
  stream start needs from the server; `infrastructure/stream-start-api.ts` implements it with the
  server's own hooks and requests, unchanged; `src/composition/providers/stream-start-provider.tsx`
  plugs it in (and the player's kept stream). Each port hook calls exactly the hook called before.
- **Own types that fit both ways** (`domain/stream-types.ts`): copies of the server's objects
  with every required field, so the server's data comes in and goes back without casts;
  `tests/stream-start-port-types.test.ts` lets the typecheck check both directions.
- **The controller and the release check** (`use-torrent-stream-controller.ts`,
  `use-playable-auto-release.ts`) move with `git mv` into `presentation/hooks/`, used through
  `@/features/stream-start`.
- **The TV release picker** (`tv-torrent-stream-picker-drawer.tsx`) moves from `src/components/tv/`
  into `presentation/`, with the feature's own types; `src/components/tv/index.ts` no longer
  re-exports it (the anime page's section imports it from `@/features/stream-start`).
- **The phone's release picker** (`torrent-stream-picker-sheet.tsx`) moves into `presentation/`.
- **The Continue watching starter** (`tv-continue-stream-starter.tsx`) moves from `src/components/tv/`
  into `presentation/` (it loads the show through the port), and its rules (`tv-continue-start.ts`)
  into `domain/`.
- **The player's next-episode stream** (`player-next-stream.tsx`) moves from
  `src/components/features/torrentstream/` into `presentation/` (it loads the show through the port).
- **Left where they are:** the anime page's section (`anime-entry-torrent-stream-section.tsx`) and
  its episode list (`torrent-stream-view.tsx`): moving them closes import cycles (the list renders
  the phone's anime page section, whose action bar opens the server download modal, which uses the
  stream start; and the TV episode card's eye reaches the player's root, whose screen imports the
  stream start). See `docs/features/stream-start-code.md`.
- Nothing changes for people using the app; the existing tests only change their import paths.
  Doc `docs/features/stream-start-code.md`.
