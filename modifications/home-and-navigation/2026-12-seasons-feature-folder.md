# The seasons row moves into its own feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/seasons/`, `src/composition/providers/seasons-provider.tsx`, `app/_layout.tsx`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/components/tv/tv-seasons-row.tsx`, `src/api/hooks/anime-franchise.hooks.ts`, `src/lib/anime-seasons/franchise.ts`, `tests/anime-seasons.test.ts`, `tests/seasons-data.test.ts`

## 2026-12 (seasons feature folder)

- **The seasons row** moves with `git mv` from `src/components/tv/` to
  `src/features/seasons/presentation/` and is exported by `presentation/public.ts`; the anime
  page imports it from `@/features/seasons`.
- **The data hook** that walks the franchise moves with `git mv` from
  `src/api/hooks/anime-franchise.hooks.ts` to the feature's
  `application/use-anime-franchise.ts`. It keeps the same React Query keys and options and the
  same walk (two entries at a time, the Details tab's entry reused), and now reaches the server
  through the feature's port (`application/ports.ts`), read from its own context
  (`application/ports-context.ts`).
- **The pure rules** (walk plan, grouping, order, progress line) move with `git mv` from
  `src/lib/anime-seasons/` to the feature's `domain/`.
- **The server implementation** (`infrastructure/seasons-api.ts`): the same `media-details/{id}`
  request, and the translation of the server's generated type into the feature's own.
- **The provider** (`src/composition/providers/seasons-provider.tsx`) puts it in the context for
  the connected server, with the app's React Query cache; `app/_layout.tsx` mounts it.
- Nothing changes for people using the app. Test `tests/seasons-data.test.ts`; docs
  `docs/features/seasons.md`, `docs/architecture/overview.md`, `src/composition/README.md`.
