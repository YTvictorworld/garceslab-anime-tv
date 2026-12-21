# Each episode resumes from its own position, also after opening another episode of the show (#122)

Date: 2026-12
Files: `src/features/player/domain/resume-position.ts`, `src/features/player/application/ports.ts`, `src/features/player/application/use-episode-positions.ts`, `src/features/player/infrastructure/episode-progress-api.ts`, `src/features/player/infrastructure/episode-progress-request.ts`, `src/features/player/infrastructure/player-api.ts`, `src/features/player/contracts/index.ts`, `src/features/player/contracts/hooks.ts`, `src/features/player/presentation/player-screen.tsx`, `src/lib/player/web-playback-plan.web.ts`, `src/components/tv/tv-library-screen.tsx`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/api/hooks/continuity.hooks.ts`, `src/api/components/websocket-event-router.ts`, `src/api/components/use-resync-on-reconnect.ts`, `src/api/generated`, `tests/episode-resume-positions.test.ts`, `src/api/hooks/continuity-refresh.ts`, `tests/episode-progress-requests.test.ts`

## 2026-12 (per-episode resume position, item 3b of #122)

- **The episode's own position** (`resume-position.ts`): the Continue watching cards and hero,
  the anime page's episode list and the player read the position saved for that episode (the
  server's `GET /api/v1/continuity/episodes`, server #360) and fall back to the show's single
  watch history row when there is none, or when the server is older and answers 404. Before,
  opening episode 5 for a few seconds replaced episode 6's position, so its card lost the bar and
  started from the beginning.
- **Watched:** an episode left at 90 % or more, or marked `completed` by the server and left at
  or near the start, has no bar and starts from the beginning. A re-watched (`completed`)
  episode left inside the resume window (from 10 s and 2 % in to 90 %) resumes there with its bar. The other thresholds (10 s / 2 % to resume, 5 % for the anime page's
  bar) are unchanged.
- **Requests** (`episode-progress-api.ts`): one request for the whole Continue watching row (up
  to 100 shows per request), which also fills each show's answer for the player; one per anime
  page. While the player is open a saved position only marks them out of date; they are read
  once when the player closes, after the save the player sends as it closes has answered (one
  Continue watching request per close, not two or three), and after a reconnection; the
  server's progress events only mark them out of date. The row's answer counts as fresh for
  30 s, like one anime's. An older server's missing route is remembered until the app restarts.
- **API types** for the two routes (`src/api/generated`).
- Tests in `tests/episode-resume-positions.test.ts`; doc in `docs/features/episode-resume.md`.
