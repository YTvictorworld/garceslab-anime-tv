# My Lists, Settings and the anime page move into their feature folders (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/my-lists/`, `src/composition/providers/my-lists-provider.tsx`, `app/(app)/(tabs)/(profile)/my-lists.tsx`, `src/components/features/my-lists/mobile-my-lists-screen.tsx`, `src/components/tv/tv-my-lists-screen.tsx`, `src/components/tv/index.ts`, `tests/my-lists-types.test.ts`, `src/features/settings/`, `src/composition/providers/settings-provider.tsx`, `app/_layout.tsx`, `app/(app)/(tabs)/(profile)/index.tsx`, `app/(app)/tv-time-zone.tsx`, `src/components/features/profile/mobile-profile-screen.tsx`, `src/components/tv/tv-settings-screen.tsx`, `src/components/tv/tv-time-zone-screen.tsx`, `src/components/tv/tv-debug-log-receiver-drawer.tsx`, `tests/settings-types.test.ts`, `tests/build-identity.test.ts`, `src/features/anime-entry/`, `src/composition/providers/anime-entry-provider.tsx`, `app/(app)/entry/anime/[id]/index.tsx`, `src/components/features/media/anime-entry-page.tsx`, `src/components/features/media/anime-entry-screen.tsx`, `src/components/tv/tv-anime-entry-screen.tsx`, `tests/anime-entry-types.test.ts`, `src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`, `src/components/features/torrentstream/torrent-stream-view.tsx`

## 2026-12 (My Lists, refactor step T-10)

- **The TV's My Lists screen** (`tv-my-lists-screen.tsx`) moves with `git mv` from
  `src/components/tv/` into `src/features/my-lists/presentation/`, next to "is this anime in my
  lists?" (the `mediaId → status` map), which the feature root keeps exporting.
- **A port for the screen** (`MyListsScreenPorts` in `application/ports.ts`, hooks in a fixed
  object) implemented by `infrastructure/my-lists-screen-api.ts` with the same hooks as before
  (the collection, its tags, the profile's favourites), plugged in by the existing
  `src/composition/providers/my-lists-provider.tsx`.
- **Own types** for the lists, entries, tags, card list data and favourites
  (`domain/my-lists-types.ts`) that fit the server's both ways (`tests/my-lists-types.test.ts`);
  a list's anime drop missing entries without a cast.
- **The route** only picks the TV screen or the phone's, which moves unchanged out of the route
  into `src/components/features/my-lists/mobile-my-lists-screen.tsx`.

## 2026-12 (Settings, refactor step T-10)

- **The TV's Settings screen** (with Settings → Updates), the time zone screen and the debug log
  receiver drawer move with `git mv` from `src/components/tv/` into
  `src/features/settings/presentation/`.
- **A port** (`application/ports.ts`, hooks in a fixed object) for the live connection's state
  (state, last close, transport), whether the server refuses it, and the connection test (the
  server's status request), implemented by `infrastructure/settings-api.ts` with the same atoms
  and request as before, plugged in by `src/composition/providers/settings-provider.tsx`.
- **Own types** for the connection's state, close and transport that fit the app's atoms both
  ways (`tests/settings-types.test.ts`).
- **The routes** only import screens: the Profile tab picks the TV's Settings screen or the
  phone's profile, which moves unchanged into
  `src/components/features/profile/mobile-profile-screen.tsx`.

## 2026-12 (the anime page, refactor step T-10)

- **The TV's anime page** (`tv-anime-entry-screen.tsx`, with its Details tab and "open another
  season") moves with `git mv` from `src/components/tv/` into `src/features/anime-entry/presentation/`.
- **A port** (`application/ports.ts`, hooks in a fixed object) for the watch history and AniList's
  page of the anime, implemented by `infrastructure/anime-entry-api.ts` with the same hooks as
  before, plugged in by `src/composition/providers/anime-entry-provider.tsx`.
- **Own types** for the anime, the episode and the details (`domain/anime-entry-types.ts`); the
  anime and the episode fit the server's both ways (`tests/anime-entry-types.test.ts`). The
  recommendations drop missing entries with a typed filter (`recommendedAnime`) instead of a cast.
- **The route** only renders the page loader, which moves unchanged out of the route into
  `src/components/features/media/anime-entry-page.tsx`.
- **The Torrents tab** (`anime-entry-torrent-stream-section.tsx` and `torrent-stream-view.tsx`,
  left in `src/components/features/torrentstream/` by T-09) moves with `git mv` into
  `src/features/anime-entry/presentation/`, with the page's own entry type (`AnimeEntry`, which fits
  the server's `Anime_Entry` both ways and the stream start's entry); the section is exported by
  `presentation/public.ts` for the phone's anime page.
