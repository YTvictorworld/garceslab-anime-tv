# Type and import-cycle checks on every pull request (#75)

Date: 2026-12
Files: `index.d.ts`, `.madgerc`, `package.json`, `package-lock.json`, `.github/workflows/webos.yml`, `src/lib/player/direct-stream-session.ts`, `src/lib/player/direct-stream.ts`, `src/lib/player/kept-direct-stream.ts`, `src/lib/player/playback-coordinator.ts`, `src/lib/player/use-mpv-player.ts`, `src/components/tv/tv-my-lists-screen.tsx`, `src/components/tv/tv-torrent-stream-picker-drawer.tsx`, `tests/import-cycles.test.ts`, `tests/madge.d.ts`

## 2026-12 (typecheck and import cycles)

- **Typecheck in CI** (`package.json` `typecheck`, `.github/workflows/webos.yml`): `tsc --noEmit`
  runs on every pull request. Its one error, the `global.css` import in `app/_layout.tsx`, is
  fixed by referencing Expo's global declarations from `index.d.ts`.
- **Import cycles in CI** (`package.json` `cycles:check`, `.madgerc`, madge 8.0.0 as a dev
  dependency): CI fails when source files import each other. The five cycles there were are
  broken without changing behaviour: the player and TV files that imported their own folder's
  `index.ts` import the defining file, and the `DirectStreamSession` type moved to
  `src/lib/player/direct-stream-session.ts`.
- Tests in `tests/import-cycles.test.ts`; doc in `docs/code-checks.md`.
