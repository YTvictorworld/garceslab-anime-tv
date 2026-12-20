# The release picker's rules move into the stream start's feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/stream-start/domain/`, `src/features/stream-start/contracts/index.ts`, `src/components/features/torrentstream/auto-select-ranking.ts`, `src/components/features/torrentstream/release-audio.ts`, `src/components/features/torrentstream/torrent-stream-picker-utils.ts`, `src/components/features/torrentstream/use-playable-auto-release.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/features/torrentstream/torrent-stream-picker-sheet.tsx`, `src/components/tv/tv-torrent-stream-picker-drawer.tsx`, `src/components/features/media/server-download-modal.tsx`, `tests/stream-start-types.test.ts`

## 2026-12 (release rules, refactor step T-09, second part)

- **`src/features/stream-start/domain/`** gets, with `git mv`, the TV's copy of the server's
  auto-select (`auto-select-ranking.ts`), the FLAC check (`release-audio.ts`) and the picker's
  small rules (`torrent-stream-picker-utils.ts`), used through `@/features/stream-start`.
- They declare their **own copies of the server's types** (`release-types.ts`, the auto-select
  profile, search and answer); the search is generic, so callers get the server's objects back.
  `tests/stream-start-types.test.ts` lets the typecheck check that they still match.
- Nothing changes for people using the app; the existing tests only change their import paths.
  Doc `docs/features/stream-start-code.md`.
