# Discover, Schedule and the home screen move into their feature folders (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/discover/`, `src/composition/providers/discover-provider.tsx`, `app/_layout.tsx`, `app/(app)/(tabs)/discover/index.tsx`, `app/(app)/(tabs)/discover/search.tsx`, `src/components/features/discover/discover-queries.ts`, `src/components/features/discover/mobile-discover-screen.tsx`, `src/components/tv/tv-discover-screen.tsx`, `tests/discover-types.test.ts`, `src/features/schedule/`, `src/composition/providers/schedule-provider.tsx`, `app/(app)/(tabs)/schedule/index.tsx`, `src/components/features/schedule/mobile-schedule-screen.tsx`, `src/components/tv/tv-schedule-screen.tsx`, `src/lib/tv/schedule-days.ts`, `tests/schedule-types.test.ts`, `tests/tv-schedule-days.test.ts`, `tests/time-zone.test.ts`, `src/features/home/`, `src/composition/providers/home-provider.tsx`, `app/(app)/(tabs)/(library)/index.tsx`, `src/components/features/anime/mobile-library-screen.tsx`, `src/components/tv/tv-library-screen.tsx`, `src/components/tv/tv-home-feed.ts`, `tests/home-types.test.ts`, `tests/tv-home-feed.test.ts`, `tests/search-anime-tab.test.ts`

## 2026-12 (Discover, refactor step T-10)

- **The TV's Discover screen** (`tv-discover-screen.tsx`) moves with `git mv` from
  `src/components/tv/` into `src/features/discover/presentation/`.
- **Its seasons** ("Top of <season>", "Best of <season>") move unchanged from
  `discover-queries.ts` into `domain/seasons.ts`; the phone's Discover and the queries use them
  through `@/features/discover`.
- **A port to the server** (`application/ports.ts`, hooks in a fixed object) implemented by
  `infrastructure/discover-api.ts` around the same AniList hooks as before, plugged in by
  `src/composition/providers/discover-provider.tsx`. Each shelf's list drops missing entries as
  the screen did (`presentAnime`, instead of a cast).
- **Own anime type** (`domain/discover-anime.ts`), a copy of the server's that fits it both ways;
  `tests/discover-types.test.ts` lets the typecheck check it.
- **The route** only picks the TV screen or the phone's, which moves unchanged out of the route
  into `src/components/features/discover/mobile-discover-screen.tsx`.

## 2026-12 (Schedule, refactor step T-10)

- **The TV's Schedule screen** (`tv-schedule-screen.tsx`) moves with `git mv` from
  `src/components/tv/` into `src/features/schedule/presentation/`, and its rules
  (`src/lib/tv/schedule-days.ts`) into `domain/`.
- **A port to the server** (`application/ports.ts`): the schedule request moves unchanged from
  the screen into `infrastructure/schedule-api.ts`, with the profile's collection lists; plugged
  in by `src/composition/providers/schedule-provider.tsx`.
- **Own types** for the schedule item and the collection lists that fit the server's
  (`tests/schedule-types.test.ts`).
- **The route** only picks the TV screen or the phone's, which moves unchanged into
  `src/components/features/schedule/mobile-schedule-screen.tsx`.

## 2026-12 (home screen, refactor step T-10)

- **The TV's home screen** (`tv-library-screen.tsx`) moves with `git mv` from `src/components/tv/`
  into `src/features/home/presentation/`, and its trending rules (`tv-home-feed.ts`) into `domain/`.
- **A port** (`application/ports.ts`) for the watch history, the library with Continue watching
  and AniList's trending shows, implemented by `infrastructure/home-api.ts` with the same hooks as
  before and plugged in by `src/composition/providers/home-provider.tsx`.
- **Own types** for the anime, episodes, Continue watching items and library lists that fit the
  server's both ways (`tests/home-types.test.ts`); a list's anime drop missing entries with a typed
  filter instead of a cast.
- **The search button** still opens the search route, whose screen is `@/features/search`'s.
- **The route** only picks the TV screen or the phone's library, which moves unchanged into
  `src/components/features/anime/mobile-library-screen.tsx`.
- Unused `Platform` imports removed from the three phone screens moved out of their routes.

