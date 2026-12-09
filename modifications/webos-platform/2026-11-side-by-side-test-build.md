# Test builds that install next to the everyday app

Date: 2026-11
Files: `webos/build.mjs`, `src/lib/webos/luna-websocket.ts`

## 2026-11 (side-by-side test build)

Merge of `feature/tv-visual` on 2026-11-24 (merge `81a2113`, no PR).

- **Another app id for a test build** (`webos/build.mjs`): `WEBOS_APP_ID` (and
  `WEBOS_APP_TITLE`) package the `.ipk` under another id and title, with its relay service
  renamed to match (`<id>.service`), so a test build installs next to the everyday app with its
  own tile, saved server and profile. Without them the build is unchanged (`app.seanime.tenji`).
- **The app learns its id at export time** (`src/lib/webos/luna-websocket.ts`): the relay
  service id comes from `EXPO_PUBLIC_WEBOS_APP_ID`, which the build sets for a custom id.
- Doc in `webos/README.md` (later `docs/building-webos.md`). The GA Test build (#29, #32) uses
  this.
