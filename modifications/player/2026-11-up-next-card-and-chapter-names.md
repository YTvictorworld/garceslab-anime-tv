# Up next card for airing shows, and chapter names (#42)

Date: 2026-11
Files: `app/(app)/(media)/player.tsx`, `src/lib/player/next-episode-availability.ts`, `src/components/tv/tv-up-next-card.tsx`, `src/lib/player/up-next.ts`, `src/components/features/player/hooks/use-auto-next-episode.ts`, `src/lib/player/chapter-types.ts`, `src/components/features/player/hooks/use-skip-data.ts`, `tests/up-next.test.ts`, `tests/up-next-one-piece.test.ts`, `tests/next-episode-availability.test.ts`, `tests/chapter-types.test.ts`

## 2026-11 (Up next card and chapter names)

The corner Up next card itself came earlier, with the `feature/up-next-corner` merge on
2026-11-24 (no PR): see "Up next card in the bottom-right corner while the video keeps playing".
This change fixes and extends it.

- **Next episode of an airing show** (`app/(app)/(media)/player.tsx`,
  `src/lib/player/next-episode-availability.ts`): Seanime Tenji found the next episode in the
  source's episode list or up to AniList's episode count. A torrent or debrid stream has no list
  and an airing show no count, so it never had a next episode: no Up next card and no *Next
  episode* button. The airing schedule (`nextAiringEpisode`) now says whether the next episode
  has aired, and one that hasn't is never offered, also from a list or with *Skip filler and
  recaps*, which doesn't fall back to an aired filler episode (downloaded files still play
  whatever the schedule says). The TV shows a non-focusable "Episode N airs ..." note instead
  of the card (`TVUpNextAiringNote` in `src/components/tv/tv-up-next-card.tsx`, the Schedule's
  time zone and format).
- **Up next timing** (`src/lib/player/up-next.ts`, `use-auto-next-episode.ts`): the ED, else a
  Preview chapter, else the last 90 seconds (was: the ED or the last 20 seconds); never during
  the opening. The hook's "may the card run" rule is a pure function.
- **Chapter names** (`src/lib/player/chapter-types.ts`, `use-skip-data.ts`): Seanime Tenji's two
  regular expressions (`opening`/`op`, `ending`/`ed`/`credits`) are replaced by a table of
  whole-word patterns (Intro, OP1, Outro, ED 2, Staff Credits, Preview, localised names) used by
  the skip buttons and the card; content chapters (Part A/B, Avant, Recap, Prologue, Epilogue)
  never count. A debug log says which source gave the skip times.
- Tests in `tests/up-next.test.ts`, `tests/up-next-one-piece.test.ts`,
  `tests/next-episode-availability.test.ts` and `tests/chapter-types.test.ts`; doc in
  `docs/episode-tags.md`.
