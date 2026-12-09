# Search as you type with the on-screen keyboard

Date: 2026-11
Files: `src/components/tv/tv-search-screen.tsx`, `src/api/hooks/search.hooks.ts`, `src/api/hooks/search-suggestions.hooks.ts`

## 2026-11 (search as you type)

Committed straight to `main` on 2026-11-23 (commits `2f376f0` and `a8354f3`, no PR).

- **Search as you type** (`src/components/tv/tv-search-screen.tsx`,
  `src/api/hooks/search.hooks.ts`): the LG system keyboard hands its text to the page only when
  it closes, so Discover › Search never searched while typing. The screen now has the
  on-screen keyboard (a letter grid for the remote: A–Z, 0–9, Space, Delete, Clear; a
  plugged-in keyboard and the remote's number keys type too) and the text changes with every
  key. The search runs 250 ms after the last key, from two letters on; a newer letter cancels
  the request it made stale, and the previous results stay up meanwhile (`keepPreviousData`).
  Suggestions sit next to the keyboard, results below. OK on the search field still opens the
  system keyboard.
- **Suggestions from one hook** (`src/api/hooks/search-suggestions.hooks.ts`):
  `useSearchSuggestions` is the only place that decides where suggestions come from; at first
  the AniList anime search the results already run (no extra request). AniList matches whole
  words only, so the empty message says to keep typing the word. The server's title index
  replaced it later the same day (see "Title suggestions from the server while typing").
- Doc in `webos/README.md` (later `docs/remote-and-navigation.md`).
