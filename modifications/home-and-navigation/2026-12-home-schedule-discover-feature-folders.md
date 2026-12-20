# Discover, Schedule and the home screen move into their feature folders (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/discover/`, `src/composition/providers/discover-provider.tsx`, `app/_layout.tsx`, `app/(app)/(tabs)/discover/index.tsx`, `app/(app)/(tabs)/discover/search.tsx`, `src/components/features/discover/discover-queries.ts`, `src/components/features/discover/mobile-discover-screen.tsx`, `src/components/tv/tv-discover-screen.tsx`, `tests/discover-types.test.ts`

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
