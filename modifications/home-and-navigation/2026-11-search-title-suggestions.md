# Title suggestions from the server while typing a search

Date: 2026-11
Files: `src/api/hooks/search-suggestions.hooks.ts`, `src/lib/search/search-suggestions.ts`, `src/components/tv/tv-search-screen.tsx`, `src/api/generated`, `tests/search-suggestions.test.ts`

## 2026-11 (title suggestions from the server's index)

Merge of `feature/search-suggest` on 2026-11-23 (merge `877d65c`, no PR), and a follow-up
commit on `main` the same night (`26bbce4`). The title index itself is on the server.

- **Suggestions from the server's title index** (`src/api/hooks/search-suggestions.hooks.ts`,
  `src/lib/search/search-suggestions.ts`, `src/components/tv/tv-search-screen.tsx`):
  `useSearchSuggestions` asks the server's `GET /api/v1/search/suggest` first, which matches
  the start of any title or synonym, so a few letters ("ble") already suggest Bleach. The
  synonym that matched shows under the title, and OK opens the anime's page. When the index
  has nothing, fails (older server) or only filters are set, the suggestions fall back to the
  AniList results the grid already loads. The results grid is unchanged.
- **Results for the first suggestion** (`src/components/tv/tv-search-screen.tsx`,
  `src/lib/search/search-suggestions.ts`): AniList matches whole words only, so a partial word
  such as "blea" showed "No results" under suggestions that already listed Bleach. When the
  typed search has no AniList results and the title index suggests a longer title, the results
  grid shows the AniList search for that title.
- **API types** for `GET /api/v1/search/suggest` and `TitleIndex_Suggestion` copied from the
  server's codegen (`src/api/generated`).
- Tests in `tests/search-suggestions.test.ts`; doc in `webos/README.md` (later
  `docs/remote-and-navigation.md`).
