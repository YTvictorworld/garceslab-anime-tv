# My Lists moves into its feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/my-lists/`, `src/composition/providers/my-lists-provider.tsx`, `app/(app)/(tabs)/(profile)/my-lists.tsx`, `src/components/features/my-lists/mobile-my-lists-screen.tsx`, `src/components/tv/tv-my-lists-screen.tsx`, `src/components/tv/index.ts`, `tests/my-lists-types.test.ts`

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
