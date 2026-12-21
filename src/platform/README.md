# src/platform

The environment the app runs in, not a feature: webOS, Tizen and native (Luna, remote keys,
spatial navigation, react-native overrides and stubs), and the contracts through which the
app uses the native modules of `modules/` (for example the mpv player). Imported as
`@/platform/...`.

- It never imports a feature (`@/features/...`) or a parked module (`@/parked/...`).
- In the new folders, only `src/composition`, `src/shared` and a feature's `presentation/`
  and `infrastructure/` import it.
- Relative paths stay inside `src/platform/`.

- `player/`: the video player's contract (`@/platform/player`, T-08 g), the only code that
  imports the native module `expo-mpv-player`; ESLint's `layers/native-modules` rule keeps it so.

The rest is not here yet: today this code is in `src/lib/webos` (Tizen included), `src/lib/tv` and
`src/lib/ota`, and moves here during the refactor (#60). See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
