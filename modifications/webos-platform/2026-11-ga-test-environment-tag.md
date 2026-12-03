# TEST ENVIRONMENT tag in the GA Test app (#32)

Date: 2026-11
Files: `src/lib/test-environment.ts`, `src/lib/webos/install.ts`, `webos/build.mjs`, `webos/app-id.mjs`, `tizen/build.mjs`, `tests/test-environment.test.ts`

## 2026-11 (GA Test: TEST ENVIRONMENT tag)

- **TEST ENVIRONMENT tag** (`src/lib/test-environment.ts`, mounted from
  `src/lib/webos/install.ts`): the GA Test app (`app.garceslab.anime.test`) shows an amber tag
  at the top right of every screen, outside the React tree, above everything and ignoring
  focus and input. Decided at build time from the app id; the app-id handling of
  `webos/build.mjs` moved to `webos/app-id.mjs`, and `tizen/build.mjs` drops a stray
  `EXPO_PUBLIC_WEBOS_APP_ID`. Tests in `tests/test-environment.test.ts`; see
  `docs/testing-on-tv.md`.
