# Up next card in the bottom-right corner while the video keeps playing

Date: 2026-11
Files: `app/(app)/(media)/player.tsx`, `src/components/features/player/hooks/use-auto-next-episode.ts`, `src/components/tv/tv-up-next-card.tsx`, `src/lib/player/up-next.ts`, `tests/up-next.test.ts`

## 2026-11 (Up next card in the corner)

Merge of `feature/up-next-corner` on 2026-11-24 (merge `166b84f`, no PR). Its timing and the
card for airing shows were changed later by #42 ("Up next card for airing shows, and chapter
names").

- **Corner card instead of a dialog** (`app/(app)/(media)/player.tsx`, new
  `src/components/tv/tv-up-next-card.tsx`): on the TV, Seanime Tenji's auto-next prompt (a
  centred dialog over a dimmed screen) is now a compact card in the bottom-right corner while
  the video keeps playing: the next episode's art, "Episode N · title" with its tag, the
  skip-filler line, a *Next episode* button that fills up over the countdown, and *Watch
  credits*. While it shows, the arrows and OK belong to the card. The early-skip prompts use
  the same card without a countdown. The phone keeps its end-of-episode countdown.
- **When it comes up** (`src/lib/player/up-next.ts`,
  `src/components/features/player/hooks/use-auto-next-episode.ts`): when the ending starts
  (chapters or AniSkip, within the last three minutes) or in the last 20 seconds, and it plays
  the next episode after 15 seconds. *Watch credits* or Back hides it until the episode ends,
  where it returns with a 10-second countdown; *Cancel* or Back there stops it for the episode.
- Tests in `tests/up-next.test.ts`; doc in `webos/README.md` (later `docs/episode-tags.md`).
