# The stream start shows generic step names, never the debrid service's name (#122)

Date: 2026-12
Files: `src/lib/player/stream-start-steps.ts`, `src/lib/player/session.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `tests/stream-start-steps.test.ts`

## 2026-12 (stream start step names)

- **Step names** (new `src/lib/player/stream-start-steps.ts`): the server's and the TV's own
  start texts ("Selecting best torrent...", "Analyzing selected torrent...", "Awaiting stream:
  45%") become "Searching for a release…", "Adding the release…", "Downloading… 45%",
  "Preparing…" and "Starting playback…"; other texts keep their words without a service name.
- **Where** (`session.ts`, the controller): the debrid stream state and the direct stream's
  loading step, as shown on the start card and the player's loading screen.
- Tests in `tests/stream-start-steps.test.ts`; docs in `docs/features/streaming.md`,
  `docs/features/home-and-schedule.md` and `webos/README.md`.
