# Canon, filler and recap tags on episode cards

Date: 2026-11
Files: `src/lib/episode-tags/episode-tags.ts`, `src/api/hooks/episode-tags.hooks.ts`, `src/components/tv/tv-episode-card.tsx`, `tests/episode-tags.test.ts`, `src/components/tv/tv-episode-tag-pill.tsx`, `src/components/tv/tv-continue-card.tsx`, `src/components/tv/tv-hero-carousel.tsx`, `src/components/tv/tv-player-controls.tsx`, `src/components/tv/tv-player-dialog.tsx`, `app/(app)/(media)/player.tsx`, `src/lib/episode-tags/request-limit.ts`, `src/lib/episode-tags/next-episode.ts`, `tests/next-episode-tags.test.ts`

## 2026-11 (episode tags)

- **Canon / filler / recap tags on TV episode cards** (`src/lib/episode-tags/episode-tags.ts`,
  `src/api/hooks/episode-tags.hooks.ts`, `src/components/tv/tv-episode-card.tsx`, and the
  anime page's library, Torrents and online stream lists): a CANON / FILLER / RECAP / MIX pill in
  the top-right corner of the art, from the server's `GET /api/v1/anime/episode-tags/{id}`
  (MyAnimeList data via Tenrai, jikan-edge and Jikan). Shown only when the server has data for
  the anime and at least one episode is filler or recap; otherwise, or on any error, cards are
  unchanged. While the server fetches, the app asks again every 4 s for about two minutes.
  Tests in `tests/episode-tags.test.ts`.
- **Episode tags beyond the anime page** (`src/components/tv/tv-episode-tag-pill.tsx`,
  `tv-continue-card.tsx`, `tv-hero-carousel.tsx`, `tv-player-controls.tsx`, `tv-player-dialog.tsx`,
  `app/(app)/(media)/player.tsx`): the pill on Continue watching cards, the hero's continue
  slide, the player's top bar, its Next button and the next-episode prompts. Requests go
  through `src/lib/episode-tags/request-limit.ts` (three at a time, one cache entry per anime).
- **Skip filler and recaps** (`src/lib/episode-tags/next-episode.ts`, a player setting synced
  per profile as `tv.skipFillerEpisodes`): next episode jumps over filler and recap episodes
  when tags are known. Tests in `tests/next-episode-tags.test.ts`.
