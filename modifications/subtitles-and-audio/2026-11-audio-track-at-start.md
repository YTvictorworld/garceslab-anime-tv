# Preferred audio track chosen at start (#41)

Date: 2026-11
Files: `src/lib/player/track-matching.ts`, `src/lib/player/use-mpv-player.ts`, `tests/audio-auto-select.test.ts`

## 2026-11 (audio track at start)

- **Audio track choice** (`src/lib/player/track-matching.ts`: `chooseAudioTrack`,
  `createAudioAutoSelect`; `src/lib/player/use-mpv-player.ts`): the preferred audio language is
  chosen whenever the audio tracks appear or change, when the profile's preferences arrive and
  once playback is ready, instead of once on the first track list (which in direct play had no
  audio track yet, so the file's default played). A track picked by hand is kept for the
  episode; tracks the TV plays silently are skipped; forced and signs & songs rules no longer
  apply to audio.
- Tests in `tests/audio-auto-select.test.ts`; doc in `docs/audio-tracks.md`.
