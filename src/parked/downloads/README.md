# Downloads: parked

Parked in Garceslab Anime on 2026-12-20 (refactor step T-11, decided on 2026-12-09; TV issue
#103, linked with server #138). The old code is deleted; this folder keeps what a future
implementation has to meet.

## What it did

The phone app could download a show's library episodes (and manga chapters) from the server to
the device, to watch without a connection: the download modal on the anime page, a queue with
progress, retries and resume after the app closed or the network dropped (the native module
`modules/expo-download-manager`), Download Settings (Wi-Fi only, background, workers), the
Anime Downloads screen and queue, a "downloaded" shelf and tab, download badges on episodes,
copies of each downloaded anime's page for offline use, and the player played the downloaded
file instead of the server's stream. The TV never downloaded anything: its download code never
ran (the background services are phone only, and nothing writes the store on the TV).

## What is kept

- `contracts/index.ts`: the `EpisodeDownloads` interface and its types.
- `isLocalServer` / `useIsLocalServer` (the server runs on this device or on a phone), which
  the player and the phone use, moved unchanged to `src/lib/local-server.ts`.
- **Download to the server** (the phone's Server Download Queue and the anime page's "Download on
  Server"): that is the server's library, through debrid (not parked) or its torrent client
  (server #138), not device downloads.
- The native module `modules/expo-download-manager` (native code stays, plan §6.4), unused now.
- The query cache still writes each anime page by id (`src/lib/query-persistence.ts`), as before;
  only the restore for downloaded media is gone (it never ran on the TV).

## TODO to bring it back

1. Decide whether device downloads come back (only for the phone app; the TV has no disk for it).
2. Create `src/features/downloads/`: `application/ports.ts` implementing `EpisodeDownloads`,
   `infrastructure/` on the native module through a contract in `src/platform/` (like the player),
   a provider in `src/composition/providers/`.
3. Bring back the screens (downloads, queue, settings), the anime page's tab and modal, the episode
   badges, the player's local-file branch (`src/lib/player/local-file-source.ts`) and the
   offline copies of downloaded pages.
4. Manga chapter downloads come back with manga (`src/parked/manga`).
5. Delete this folder.

## The old code

Git tag [`before-parking`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking), and the last commit that had it,
[`58a1702`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702):

- `src/lib/downloads/` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/downloads), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/downloads))
- `src/atoms/download-settings.atoms.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/atoms/download-settings.atoms.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/atoms/download-settings.atoms.ts))
- `app/(app)/(media)/anime-downloads.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28media%29/anime-downloads.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28media%29/anime-downloads.tsx))
- `app/(app)/(media)/anime-download-queue.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28media%29/anime-download-queue.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28media%29/anime-download-queue.tsx))
- `app/(app)/(tabs)/(profile)/download-settings.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/app/%28app%29/%28tabs%29/%28profile%29/download-settings.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/app/%28app%29/%28tabs%29/%28profile%29/download-settings.tsx))
- `src/lib/offline/download-entry-snapshot-store.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/download-entry-snapshot-store.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/download-entry-snapshot-store.ts))
- `src/lib/offline/download-snapshot-refresh-service.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/download-snapshot-refresh-service.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/download-snapshot-refresh-service.ts))
- `src/components/features/anime/downloaded-anime-list.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/anime/downloaded-anime-list.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/anime/downloaded-anime-list.tsx))
- `src/components/features/media/downloaded-media-shelf.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/media/downloaded-media-shelf.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/media/downloaded-media-shelf.tsx))
- `src/components/features/media/anime-entry-downloaded-view.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/media/anime-entry-downloaded-view.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/media/anime-entry-downloaded-view.tsx))
- `src/components/features/media/download-episodes-modal.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/media/download-episodes-modal.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/media/download-episodes-modal.tsx))
- At the same commit: the download parts of `src/lib/offline/offline-entry-resolver.ts`,
  `src/lib/query-persistence.ts`, `src/lib/player/local-file-source.ts`,
  `src/api/hooks/anime_entries.hooks.ts`, `src/components/features/anime/episode-list-item.tsx`,
  `src/components/features/anime/mobile-library-screen.tsx`, `src/components/features/media/anime-entry-screen.tsx`,
  `src/components/features/media/anime-entry-action-bar.tsx`, `src/components/features/profile/mobile-profile-screen.tsx`,
  `src/lib/profile/profile-info.ts` and `app/(app)/_layout.tsx`.
