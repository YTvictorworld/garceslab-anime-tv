# Lilac colours, logo and icons for Garceslab Anime

Date: 2026-11
Files: `global.css`, `src/constants/colors.ts`, `src/components/features/player/constants.ts`, `app.config.ts`, `app/_layout.tsx`, `src/lib/webos/install.ts`, `webos/appinfo.json`, `branding/logo.svg`, `branding/splash.svg`, `src/assets/images`, `webos/icon.png`, `webos/largeIcon.png`, `webos/splash.png`, `src/components/tv`, `src/components/features`, `src/components/shared`

## 2026-11 (lilac colour identity)

Committed straight to `main` on 2026-11-23 (commit `bcb5d24`, no PR). Colours, logo and icons
only; no behaviour changes.

- **Colours** (`global.css`, `src/constants/colors.ts`,
  `src/components/features/player/constants.ts`): Seanime Tenji's indigo brand
  (`rgb(97 82 223)`) and neutral greys are replaced by a lilac brand and accent
  (`rgb(164 67 207)`, player accent `#cdb2de`) and slightly purple-tinted dark backgrounds
  (`#0d0b0f`). The webOS loader page (`src/lib/webos/install.ts`), the Expo splash and Android
  icon backgrounds (`app.config.ts`) and the webOS `iconColor` and `bgColor`
  (`webos/appinfo.json`) follow.
- **Hard-coded colours** in TV, player, manga, download and shared components
  (`src/components/tv`, `src/components/features`, `src/components/shared`, some screens in
  `app/`) now use the new brand colours.
- **Logo, splash and icons** (`branding/logo.svg`, `branding/splash.svg`, the PNGs in
  `src/assets/images`, `webos/icon.png`, `webos/largeIcon.png`, `webos/splash.png`) redrawn in
  the lilac colours.
