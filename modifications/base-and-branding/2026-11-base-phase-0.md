# First webOS changes, Garceslab Anime branding and project files (phase 0)

Date: 2026-11
Files: `src/lib/webos/spatial-navigation.ts`, `src/lib/webos/remote.ts`, `src/components/tv/*`, `src/lib/player/session.ts`, `src/lib/player/resume-position.ts`, `tests/`, `branding/*.svg`, `branding/export.sh`, `app.config.ts`, `.github/workflows/webos.yml`, `.github/workflows/release.yml`, `package-lock.json`

## 2026-11 (base, phase 0)

All for the LG webOS build:

- **Focus engine:** screens marked `inert` by Expo Router count as hidden, so the D-pad no
  longer lands on a control of a hidden tab; the Magic Remote wheel scrolls the page before
  a sideways row (`src/lib/webos/spatial-navigation.ts`, `src/lib/webos/remote.ts`).
- **Continue watching:** the start screen's cards and the hero's Play/Resume play the episode
  directly (debrid/torrent streams start on the card, with status and Back to cancel);
  "Upcoming" cards for airing shows that are caught up, with an optional build-time time zone
  (`EXPO_PUBLIC_TV_TIME_ZONE`) (`src/components/tv/*`, `src/lib/player/session.ts`, torrent
  stream controller).
- **Resume rule:** on the web TV builds an episode resumes, and its card shows progress, from
  10 seconds in up to 90 % (`src/lib/player/resume-position.ts` and its callers).
- Tests for the above in `tests/`, and notes in `webos/README.md`.
- **Branding:** a placeholder Garceslab Anime logo and splash (`branding/*.svg`, exported by
  `branding/export.sh`) replace Seanime Tenji's webOS icons and splash and the logo inside the
  app; the webOS title, vendor and description, and the Expo app name, say "Garceslab Anime".
  The webOS app id stays `app.seanime.tenji` for now.
- **OTA updates off** (`app.config.ts`): native builds no longer fetch Seanime Tenji's
  over-the-air updates, which would replace this app's code. The webOS build never used them.
- **Project files:** this file, `NOTICE`, a new `README.md`, issue templates, GitHub Actions
  workflows that build the webOS `.ipk` on every change (`webos.yml`) and attach it to a
  GitHub Release on version tags (`release.yml`), Dependabot, and the tracked
  `package-lock.json`.
