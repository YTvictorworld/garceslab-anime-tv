# Unused features are parked: Nakama, manga, online streaming, downloads, offline mode (#122)

Date: 2026-12
Files: `src/parked/`, `src/api/hooks/nakama.hooks.ts`, `src/components/features/manga/`, `app/(app)/(tabs)/(manga)/`, `app/(app)/(tabs)/_layout.tsx`, `app/(app)/entry/manga/[id]/index.tsx`, `app/(app)/(media)/manga-reader.tsx`, `app/(app)/(media)/manga-downloads.tsx`, `app/(app)/(media)/manga-download-queue.tsx`, `src/hooks/use-manga-chapters.ts`, `src/hooks/use-manga-library-collection.ts`, `src/api/hooks/manga_download.hooks.ts`, `src/api/hooks/manga.hooks.ts`, `src/components/features/media/media-entry-card.tsx`, `src/components/features/media/media-entry-quick-info-sheet.tsx`, `src/lib/utils/filtering.ts`, `src/components/features/profile/mobile-profile-screen.tsx`, `src/components/shared/not-available-screen.tsx`, `docs/features/home-and-schedule.md`, `docs/architecture/overview.md`, `AGENTS.md`

## 2026-12 (parking, refactor step T-11)

Following the refactor plan (decided on 2026-12-09), features Garceslab Anime doesn't use leave
the app as switched-off skeletons in `src/parked/<name>/`: a `contracts/` folder with the
interface a future implementation has to meet, and a `README.md` with what the feature did, a
TODO list and links to the old code (git tag `before-parking`, and the last commit that had it).

- **Nakama** (watch together): the server's hooks (`src/api/hooks/nakama.hooks.ts`), which no
  screen used, are deleted; `src/parked/nakama/`.
- **Manga** (phone only; the TV never had it): the Manga tab, the manga page, the reader, the
  manga download routes, the manga module's hooks and the unread chapter badge on manga cards
  are deleted; `src/parked/manga/`. Opening a manga title, which the phone still lists from
  AniList (My Lists, Discover, search), shows a "not available" screen
  (`src/components/shared/not-available-screen.tsx`).
