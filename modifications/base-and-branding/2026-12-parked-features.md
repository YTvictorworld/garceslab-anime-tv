# Unused features are parked: Nakama, manga, online streaming, downloads, part of offline mode (#122)

Date: 2026-12
Files: `src/parked/`, `src/api/hooks/nakama.hooks.ts`, `src/components/features/manga/`, `app/(app)/(tabs)/(manga)/`, `app/(app)/(tabs)/_layout.tsx`, `app/(app)/entry/manga/[id]/index.tsx`, `app/(app)/(media)/manga-reader.tsx`, `app/(app)/(media)/manga-downloads.tsx`, `app/(app)/(media)/manga-download-queue.tsx`, `src/hooks/use-manga-chapters.ts`, `src/hooks/use-manga-library-collection.ts`, `src/api/hooks/manga_download.hooks.ts`, `src/api/hooks/manga.hooks.ts`, `src/components/features/media/media-entry-card.tsx`, `src/components/features/media/media-entry-quick-info-sheet.tsx`, `src/lib/utils/filtering.ts`, `src/components/features/profile/mobile-profile-screen.tsx`, `src/components/shared/not-available-screen.tsx`, `docs/features/home-and-schedule.md`, `src/components/features/onlinestream/`, `src/components/tv/tv-onlinestream-manual-match-drawer.tsx`, `src/components/tv/index.ts`, `src/api/hooks/onlinestream.hooks.ts`, `src/api/hooks/extensions.hooks.ts`, `src/features/anime-entry/presentation/tv-anime-entry-screen.tsx`, `src/components/features/media/anime-entry-screen.tsx`, `src/components/features/media/anime-entry-view-switcher.tsx`, `src/components/features/media/anime-entry-view-utils.ts`, `src/components/features/media/anime-entry-page.tsx`, `src/hooks/use-anime-library-collection.ts`, `src/lib/continue-watching-order.ts`, `src/features/home/domain/home-types.ts`, `src/features/home/presentation/tv-library-screen.tsx`, `src/lib/player/playback-coordinator.ts`, `src/features/player/application/playback-session.ts`, `src/features/player/contracts/hooks.ts`, `src/features/player/presentation/player-screen.tsx`, `webos/README.md`, `docs/features/seasons.md`, `src/lib/offline/offline-entry-store.ts`, `src/lib/offline/use-offline.ts`, `docs/features/player-code.md`, `src/lib/downloads/`, `src/lib/local-server.ts`, `src/atoms/download-settings.atoms.ts`, `app/(app)/(media)/anime-downloads.tsx`, `app/(app)/(media)/anime-download-queue.tsx`, `app/(app)/(tabs)/(profile)/download-settings.tsx`, `app/(app)/(tabs)/(profile)/_layout.tsx`, `app/(app)/_layout.tsx`, `src/lib/offline/download-entry-snapshot-store.ts`, `src/lib/offline/download-snapshot-refresh-service.ts`, `src/lib/offline/offline-entry-resolver.ts`, `src/lib/offline/index.ts`, `src/lib/query-persistence.ts`, `src/lib/player/local-file-source.ts`, `src/api/hooks/anime_entries.hooks.ts`, `src/components/features/anime/downloaded-anime-list.tsx`, `src/components/features/anime/episode-list-item.tsx`, `src/components/features/anime/mobile-library-screen.tsx`, `src/components/features/media/downloaded-media-shelf.tsx`, `src/components/features/media/anime-entry-downloaded-view.tsx`, `src/components/features/media/download-episodes-modal.tsx`, `src/components/features/media/anime-entry-action-bar.tsx`, `src/components/features/media/server-download-modal.tsx`, `src/lib/profile/profile-info.ts`, `docs/features/seasons.md`, `docs/architecture/overview.md`, `AGENTS.md`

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
- **Online streaming**: the anime page's Online tab (TV and phone), its controller, the manual
  match (phone sheet, TV drawer) and the server's online stream hooks are deleted;
  `src/parked/onlinestream/`. The app behaves as with the server's online streaming setting
  off: no Online tab (a request for it opens Library) and Continue watching never picks it. The
  player can still play an online source; nothing starts one.
- **Downloads** (the phone's episode and manga chapter downloads to the device; the TV never ran
  them): the store, queue, native downloads, Download Settings, the downloads screens, the
  download modal and badges, the anime page's Downloads tab and the library's downloaded shelf,
  the offline copies of downloaded pages, and the player's downloaded-file branch are deleted;
  `src/parked/downloads/`. `isLocalServer` moves unchanged to `src/lib/local-server.ts`.
  Download to the server (debrid or the server's torrent client) stays.
- **Offline mode, in part**: the saved offline copies of anime pages (no screen used the save
  hooks any more) and the manga progress queued offline are deleted; `src/parked/offline/` says
  why the rest stays: the webOS TV uses the connection state, *Switch to offline mode*, the
  offline banner, the queue of list changes made while disconnected and the server's local
  catalog.
