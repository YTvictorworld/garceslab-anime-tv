# Direct play reads earlier subtitle lines in fewer requests after a resume (#52)

Date: 2026-11
Files: `src/lib/player/mkv/subtitle-extractor.ts`, `tests/mkv-subtitle-backfill.test.ts`

## 2026-11 (direct play: subtitle reads when resuming mid-file)

- **Backward subtitle reads** (`src/lib/player/mkv/subtitle-extractor.ts`): after a resume or
  seek mid-file, the lines before the playhead are read in merged reads (`coalesceAround`: back
  from the latest unread line, same 2 MiB gap and 6 MiB read caps as the forward reads) instead
  of about one subtitle block per request. Order, pacing and pausing are unchanged: the
  playhead's lines first, background reads paced and stopped while the video buffers or seeks.
- Tests in `tests/mkv-subtitle-backfill.test.ts`; doc in `docs/direct-play.md`.
