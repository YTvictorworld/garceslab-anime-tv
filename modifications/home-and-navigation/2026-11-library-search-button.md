# Library search opens from a round button next to the nav bar

Date: 2026-11
Files: `src/components/tv/tv-library-screen.tsx`, `src/components/tv/tv-library-search-screen.tsx`, `app/(app)/(tabs)/(library)/search.tsx`, `app/(app)/(tabs)/(library)/_layout.tsx`

## 2026-11 (library search button)

Merge of `feature/tv-ux-fixes` on 2026-11-24 (merge `83353cc`, no PR). The profile parts of
that merge (editing profiles, the *Switch profile* drawer) are in "Profiles on the TV"
(profiles, phase 1).

- **Search button** (`src/components/tv/tv-library-screen.tsx`): the 480 px "Search your anime
  library" field at the top left of the Anime tab ran into the centred nav bar on the TV,
  whose font is wider than a desktop browser's. It is now a round search button as tall as
  the bar, left of it, which stays visible while the page scrolls. The scroll-linked fade of
  the old field is gone.
- **Library search screen** (new `src/components/tv/tv-library-search-screen.tsx` and route
  `app/(app)/(tabs)/(library)/search.tsx`, registered in `_layout.tsx`; the phone is sent back
  to the library): laid out like Discover's search (Back, the field, the on-screen keyboard,
  then the matching titles). It searches the profile's own lists locally, so matches update
  with every key.
- Doc in `webos/README.md` (later `docs/home-and-schedule.md` and
  `docs/remote-and-navigation.md`).
