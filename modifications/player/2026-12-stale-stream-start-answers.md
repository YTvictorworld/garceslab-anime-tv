# A late answer of an old stream start no longer clears the new one (#122)

Date: 2026-12
Files: `src/lib/player/stream-start.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `tests/stream-start.test.ts`

## 2026-12 (stale stream start answers, #120)

- **Start answers** (`stream-start.ts`: `startAnswerAction`, `cancelMayClear`; the controller):
  the success and failure callbacks of a debrid start check that their start is still the
  current one. A late answer of a cancelled or replaced start is ignored instead of clearing the
  newer start's state or showing its error; `STREAM_START_SUPERSEDED` and
  `STREAM_START_SESSION_ENDED` end the start quietly; a cancel answered after a newer start
  began leaves it alone.
- Tests in `tests/stream-start.test.ts`; doc in `docs/features/streaming.md`.
