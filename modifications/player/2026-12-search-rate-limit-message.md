# Plain words when the search service limits the searches (#122)

Date: 2026-12
Files: `src/shared/utils/server-errors.ts`, `src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts`, `src/features/player/infrastructure/session.ts`, `src/features/stream-start/domain/auto-select-ranking.ts`, `tests/start-error-text.test.ts`

## 2026-12 (search rate limit and raw error texts)

- **Rate limit** (`server-errors.ts`, `startErrorText`): the server's `SEARCH_RATE_LIMITED`, or an
  older server's text with `RATE_LIMIT_EXCEEDED` or `status:429`, reads "Too many searches right
  now. Wait a minute and try again." instead of the raw text. Not the episode-not-found card.
- **Internal dumps** ("promise rejected:", "map[", a panic) are never shown; a generic sentence is,
  and the raw error stays in the debug log.
- **Release check** (`auto-select-ranking.ts`): a search source stops its remaining resolutions
  after an error instead of sending more searches; an empty answer still tries the next one.
- Tests in `tests/start-error-text.test.ts`; doc in `docs/features/streaming.md`.
