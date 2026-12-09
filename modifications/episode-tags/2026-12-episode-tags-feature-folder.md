# Episode tags move into their own feature folder (nothing changes for you) (#93)

Date: 2026-12
Files: `src/features/episode-tags/`, `src/shared/utils/request-limit.ts`, `src/components/tv/tv-episode-tag-for.tsx`, `src/api/hooks/episode-tags.hooks.ts`, `src/lib/player/next-episode-availability.ts`, `app/(app)/(media)/player.tsx`, `src/components/tv/`, `src/components/features/onlinestream/anime-entry-onlinestream-section.tsx`, `src/components/features/torrentstream/torrent-stream-view.tsx`, `tests/episode-tags.test.ts`, `tests/next-episode-tags.test.ts`

## 2026-12 (episode tags feature folder)

- **The episode tags feature** (`src/features/episode-tags/`, refactor step T-07): the first code
  that moves into the refactor's folders, with `git mv`. `src/lib/episode-tags/episode-tags.ts`
  and `next-episode.ts` go to `domain/`, the pill (`src/components/tv/tv-episode-tag-pill.tsx`)
  to `presentation/`, and `contracts/index.ts` lists what other code may use; `index.ts`
  re-exports it and the pill. `domain/` declares the tag kinds and the server's response itself
  instead of importing the API types (the folder rules forbid it); the API hook checks at
  compile time that the two still match. Callers import `@/features/episode-tags`.
- **Left outside on purpose:** the API hook (`src/api/hooks/episode-tags.hooks.ts`), until the
  folder rules say how a feature's `infrastructure/` is wired in; and the home hero's pill that
  fetches its own tags, now `src/components/tv/tv-episode-tag-for.tsx` (it calls that hook).
  The request limiter moves to `src/shared/utils/request-limit.ts`. Up next, the Skip filler
  setting and the chapter names stay with the player.
- Nothing changes for people using the app. Docs: `docs/features/episode-tags.md` (code paths)
  and `docs/architecture/overview.md` (status).
