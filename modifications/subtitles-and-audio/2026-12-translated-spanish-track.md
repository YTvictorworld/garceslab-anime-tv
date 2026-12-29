# The server's Spanish translation shows up as a subtitle track

Date: 2026-12
Files: `modules/expo-mpv-player/src/MpvPlayer.types.ts`, `modules/expo-mpv-player/src/web/web-video-player.ts`, `modules/expo-mpv-player/src/web/streamed-lines.ts`, `src/features/player/presentation/hooks/use-mpv-player.ts`, `src/features/player/presentation/player-screen.tsx`, `src/features/player/infrastructure/session.ts`, `src/lib/player/types.ts`, `src/lib/player/web-playback-plan.web.ts`, `app/_layout.tsx`, `tests/subtitle-translation.test.ts`

## 2026-12 (subtitles: the translated Spanish track, plan F5 / T-12)

- **The track** (new `src/features/subtitle-translation/`, read from the debrid link's
  `subtitleTranslation` in `session.ts`, added to direct play in `web-playback-plan.web.ts`):
  "Español latino (traducción automática)" after the file's tracks, its lines asked for with
  `lines?since=` when the job's websocket events say so, its label with the progress in the
  subtitle list (`player-screen.tsx`).
- **Replacing a line** (`MpvPlayer.types.ts`, `web-video-player.ts`, new `streamed-lines.ts`,
  MPL-2.0): a streamed line may carry an `id`; a later line with the same id replaces it (its
  text cue and its ASS packet; libass reads the track again when it already had the old one).
  Subtitle tracks report their stream number (`streamNumber`).
- **The automatic switch** (`use-mpv-player.ts`): the usual start-up choice leaves the translated
  track out; the player switches to it once when the profile has automatic translation on,
  prefers Spanish, hasn't picked a track itself, and the translation has lines near the position.
- **Later jobs and relayed streams** (review fixes): a job the server starts after the stream
  (after OCR of image subtitles, or a state too late for the link) adds the track while playing;
  relayed and converted streams take the server's announcement (`native-player-subtitle-translation`);
  libass re-reads a track with replaced lines at most every 2 s (`web-video-player.ts`).
- Tests in `tests/subtitle-translation.test.ts`; doc in `docs/features/subtitle-translation.md`.
