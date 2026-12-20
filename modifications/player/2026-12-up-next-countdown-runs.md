# The Up next countdown goes down and plays the next episode (#122)

Date: 2026-12
Files: `src/lib/player/up-next-countdown.ts`, `src/components/features/player/hooks/use-auto-next-episode.ts`, `tests/up-next-countdown.test.ts`

## 2026-12 (Up next countdown, #94)

- **Countdown timer** (new `src/lib/player/up-next-countdown.ts`, used by
  `use-auto-next-episode.ts`): the 1-second tick was an effect that depended on the player's
  `playNextEpisode`, a new function on every render; the player renders several times a second
  while the video plays, so the timeout was cleared before it fired and the card stayed at "15
  seconds". The timer now ticks on its own and calls the latest function at 0.
- Tests in `tests/up-next-countdown.test.ts`; doc in `docs/features/episode-tags.md`.
