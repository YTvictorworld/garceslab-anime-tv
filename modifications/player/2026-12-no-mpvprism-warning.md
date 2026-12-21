# The player no longer warns about the server's mpv player (MpvPrism) (#122)

Date: 2026-12
Files: `src/lib/player/session.ts`, `src/lib/player/direct-stream.ts`, `tests/no-mpvprism.test.ts`

## 2026-12 (MpvPrism warning removed, #119)

- **Player events** (`session.ts`, `direct-stream.ts`): the `mpvcore` "open-and-await" branch
  and its toast ("The server has MpvPrism turned on…") and the `MPVCORE_EVENT` constant are
  removed: the server always opens direct streams in its video core now (server #225), so the
  event can't come. Direct play, debrid streaming and manual tracking are unchanged.
- Tests in `tests/no-mpvprism.test.ts`; doc in `docs/features/streaming.md`.
