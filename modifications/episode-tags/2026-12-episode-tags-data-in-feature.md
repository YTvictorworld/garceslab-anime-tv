# Episode tags fetch their data from inside their feature (nothing changes for you) (#98)

Date: 2026-12
Files: `src/features/episode-tags/`, `src/composition/providers/episode-tags-provider.tsx`, `app/_layout.tsx`, `src/api/hooks/episode-tags.hooks.ts`, `src/components/tv/tv-episode-tag-for.tsx`, `app/(app)/(media)/player.tsx`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/components/tv/tv-continue-card.tsx`, `src/components/tv/tv-hero-carousel.tsx`, `src/components/features/onlinestream/anime-entry-onlinestream-section.tsx`, `src/components/features/torrentstream/torrent-stream-view.tsx`, `tests/episode-tags-data.test.ts`

## 2026-12 (episode tags data in the feature)

- **The data hooks** (`useEpisodeTags`, `useEpisodeTag`) move with `git mv` from
  `src/api/hooks/episode-tags.hooks.ts` to `src/features/episode-tags/application/use-episode-tags.ts`.
  They keep the same React Query key and options, and now ask for tags through the feature's
  port (`application/ports.ts`), read from its own context (`application/ports-context.ts`).
- **The server implementation** (`infrastructure/episode-tags-api.ts`): the request, its limit of
  a few at a time and the translation of the generated type into the feature's own.
- **The provider** (`src/composition/providers/episode-tags-provider.tsx`) puts it in the context
  for the connected server; `app/_layout.tsx` mounts it inside the React Query provider.
- **The home hero's pill that fetches its own tags** moves with `git mv` from
  `src/components/tv/tv-episode-tag-for.tsx` to the feature's `presentation/`, exported by
  `presentation/public.ts`. Callers import everything from `@/features/episode-tags`.
- Nothing changes for people using the app. Test `tests/episode-tags-data.test.ts`; docs
  `docs/features/episode-tags.md`, `docs/architecture/overview.md`, `src/composition/README.md`.
