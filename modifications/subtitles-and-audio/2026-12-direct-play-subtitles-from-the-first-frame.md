# Direct play shows subtitles from the first frame (#59)

Date: 2026-12
Files: `src/lib/player/direct-play-first-subtitles.ts`, `src/lib/player/direct-play-session.ts`, `src/lib/player/web-playback-plan.web.ts`, `src/lib/player/mkv/subtitle-extractor.ts`, `modules/expo-mpv-player/src/web/start-hold.ts`, `modules/expo-mpv-player/src/web/web-video-player.ts`, `modules/expo-mpv-player/src/MpvPlayer.types.ts`, `src/lib/player/types.ts`, `src/lib/player/use-mpv-player.ts`, `src/lib/player/direct-play-startup.ts`, `tests/direct-play-first-subtitles.test.ts`, `tests/direct-play-startup-timing.test.ts`

## 2026-12 (direct play: subtitles from the first frame)

- **First subtitle lines before play** (`src/lib/player/direct-play-first-subtitles.ts`,
  `direct-play-session.ts`): right after the header, while the `<video>` loads, the shown
  track's lines of the first 20 s from the start position (the beginning or the resume point)
  are read with the header's unpaced reader, in at most 8 small reads, plus the fonts when the
  set is 8 MiB or less. Only with subtitles on and a text track to show. A stream from Continue
  watching starts at the watch history's resume point (`directPlayStartSec`, passed from
  `web-playback-plan.web.ts`), so the lines are read there and the `<video>` starts there.
- **Subtitle extractor** (`src/lib/player/mkv/subtitle-extractor.ts`): `readWindow` reads the
  blocks of a time window with a given reader; the usual reads wait for it, so nothing is read
  twice.
- **Web player** (`modules/expo-mpv-player/src/web/start-hold.ts`, `web-video-player.ts`,
  `MpvPlayer.types.ts`; `src/lib/player/types.ts`, `use-mpv-player.ts`): a source's
  `startHold` holds play() until it is ready, at most 1.5 s after `canplay` (4 s when no
  `canplay` comes); the viewer's own play or pause ends the hold. `modules/expo-mpv-player` is under the
  MPL-2.0: the changed files and the new `start-hold.ts` stay MPL-2.0.
- **Startup timings** (`src/lib/player/direct-play-startup.ts`): Playback stats and the log line
  show `first subtitles ready X ms (waited Y ms / cap Z ms)`.
- Tests in `tests/direct-play-first-subtitles.test.ts` and
  `tests/direct-play-startup-timing.test.ts`; doc in `docs/direct-play.md` and `webos/README.md`.
