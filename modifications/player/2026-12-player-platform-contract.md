# The app uses the video player through one contract in src/platform (nothing changes for you) (#122)

Date: 2026-12
Files: `src/platform/player/index.ts`, `src/platform/README.md`, `tools/eslint-layers.mjs`, `tests/fixtures/eslint-layers/native-modules-player.txt`, `tests/fixtures/eslint-layers/native-modules-ok.txt`, `src/features/player/application/player-preferences.ts`, `src/features/player/presentation/`, `src/lib/player/`

## 2026-12 (video player contract, refactor step T-08 g)

- **`@/platform/player`** re-exports the video view, its module and the types the app uses from
  the native module `expo-mpv-player`; the 15 files of `src/` that imported the module now import
  the contract. Metro still resolves the module's platform files, so webOS plays as before.
- **ESLint `layers/native-modules`** fails on a direct import of `expo-mpv-player` outside
  `src/platform/`, with a failing and a passing fixture.
- `application/player-preferences.ts` keeps its own copy of the video output type, since
  `application/` doesn't import the platform.
- Nothing changes for people using the app. Docs `docs/features/player-code.md`,
  `docs/architecture/folder-rules.md`, `docs/architecture/overview.md`.
