# Direct play no longer loses subtitle lines (#45)

Date: 2026-11
Files: `src/lib/player/mkv/subtitle-extractor.ts`, `src/lib/player/direct-play-diagnostics.ts`, `tests/mkv-subtitle-cluster-header.test.ts`, `tests/mkv-subtitles-local-file.test.ts`

## 2026-11 (direct play: lost subtitle lines)

- **Locating subtitle blocks from the Cues** (`src/lib/player/mkv/subtitle-extractor.ts`): when
  a read doesn't include a cluster's header, its length is no longer taken from the first byte
  pattern that looks like a block of the right track. A candidate must be a complete SimpleBlock
  or BlockGroup of the cue's track, a guess is kept only when it is the only one and is dropped
  when another block of the cluster doesn't match it, and an unclear case reads the cluster's
  header. A block that runs past the end of the file is given up on instead of being read again
  forever. Blocks given up on are counted (`dropped`) and shown in the direct-play summary
  (`src/lib/player/direct-play-diagnostics.ts`).
- Tests in `tests/mkv-subtitle-cluster-header.test.ts` and an optional local check,
  `tests/mkv-subtitles-local-file.test.ts`; doc in `docs/direct-play.md`.
