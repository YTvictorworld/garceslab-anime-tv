# The two TV search screens move into their own feature folder (nothing changes for you)

Date: 2026-12
Files: `src/features/search/`, `src/composition/providers/search-provider.tsx`, `app/_layout.tsx`, `app/(app)/(tabs)/discover/search.tsx`, `app/(app)/(tabs)/(library)/search.tsx`, `src/components/tv/tv-search-screen.tsx`, `src/components/tv/tv-library-search-screen.tsx`, `src/api/hooks/search.hooks.ts`, `src/api/hooks/search-suggestions.hooks.ts`, `src/api/hooks/manga-search.hooks.ts`, `src/lib/search/search-suggestions.ts`, `tests/search-data.test.ts`, `tests/search-suggestions.test.ts`

## 2026-12 (search feature folder)

- **The screens** (Discover › Search and the library search) move with `git mv` from
  `src/components/tv/` to `src/features/search/presentation/`; the routes import them from
  `@/features/search`.
- **The data hooks** (`useInfiniteAnimeSearch`, `useSearchSuggestions`) move with `git mv` to the
  feature's `application/`. They keep the same React Query keys and options, and now reach the
  server through the feature's port (`application/ports.ts`), read from its own context
  (`application/ports-context.ts`). The phone's manga search, which stays, is now
  `src/api/hooks/manga-search.hooks.ts`.
- **The suggestion rules** move with `git mv` from `src/lib/search/` to the feature's `domain/`,
  with the feature's own types for what the server sends (`domain/search-anime.ts`).
- **The server implementation** (`infrastructure/search-api.ts`): the AniList search and the
  title index requests, their logs, and the translation of the generated types.
- **The provider** (`src/composition/providers/search-provider.tsx`) puts it in the context for
  the connected server, and opens the anime page when a result is chosen (the same route as
  before); `app/_layout.tsx` mounts it.
- Nothing changes for people using the app. Test `tests/search-data.test.ts`; docs
  `docs/features/remote-and-navigation.md`, `docs/architecture/overview.md`,
  `src/composition/README.md`.
