# Direct play starts faster (#55)

Date: 2026-11
Files: `src/lib/player/mkv/mkv-demux.ts`, `src/lib/player/direct-play-readers.ts`, `src/lib/player/direct-play-session.ts`, `src/lib/player/direct-play-startup.ts`, `src/lib/player/direct-play-diagnostics.ts`, `src/lib/player/session.ts`, `src/lib/player/types.ts`, `tests/direct-play-startup.test.ts`, `tests/direct-play-startup-timing.test.ts`

## 2026-11 (direct play: faster start)

- **Header read** (`src/lib/player/mkv/mkv-demux.ts`): the first read is 256 KiB, the Cues are
  read (512 KiB) as soon as the SeekHead names them, in parallel with one 64 KiB read past the
  attachments, and every read is kept so no range is read twice (3 requests in 2 round trips
  instead of 7 sequential ones on a typical WEB-DL). `readMkvIndex` reports its steps.
- **Readers** (`src/lib/player/direct-play-readers.ts`, `direct-play-session.ts`): the header
  is read without the 1 s pacing; the subtitle and font reads (paced as before) wait for the
  first frame, and the fonts no longer wait a fixed 4 s.
- **Startup timings** (`src/lib/player/direct-play-startup.ts`, `direct-play-diagnostics.ts`,
  `session.ts`, `types.ts`): when the link arrived, each header step, the `<video>`'s
  loadstart/loadedmetadata/canplay/playing and first `timeupdate`, and the first subtitle
  lines and fonts, in Playback stats and one log line per start.
- Tests in `tests/direct-play-startup.test.ts` and `tests/direct-play-startup-timing.test.ts`;
  doc in `docs/direct-play.md` and `webos/README.md`.
