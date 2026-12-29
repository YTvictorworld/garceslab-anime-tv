# Releases the TV can't play are converted by the server

Date: 2026-12
Files: `src/features/direct-play/infrastructure/direct-play-session.ts`, `src/features/direct-play/application/ports.ts`, `src/features/direct-play/domain/direct-play-policy.ts`, `src/features/player/infrastructure/session.ts`, `src/features/player/presentation/player-screen.tsx`, `src/features/stream-start/presentation/player-next-stream.tsx`, `src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts`, `src/features/stream-start/infrastructure/stream-start-api.ts`, `src/features/stream-start/domain/stream-types.ts`, `src/lib/player/direct-play-mode.ts`, `src/lib/player/direct-stream.ts`, `src/lib/player/web-playback-plan.web.ts`, `src/lib/player/direct-stream-format.ts`, `src/composition/providers/direct-play-provider.tsx`, `modules/expo-mpv-player/src/MpvPlayer.types.ts`, `modules/expo-mpv-player/src/web/web-video-player.ts`, `tests/server-conversion.test.ts`, `tests/stream-start-port-types.test.ts`

## 2026-12 (player: the TV's part of the server's conversion, server #100 PR 3)

- **The start** (`use-torrent-stream-controller.ts`, `stream-start-api.ts`, `stream-types.ts`):
  every debrid start sends the TV's capability profile (`{"preset": "lg-webos", "model"}`); a
  start through the server asks for the server's decision (`playbackType: "browser"`) when the
  server has it (`direct-play-mode.ts`, `direct-stream.ts`, `player-next-stream.tsx`).
- **Converting by exception** (`direct-play-session.ts`, `direct-play-policy.ts`,
  `player-screen.tsx`): a release whose header shows Hi10p video, only DTS/TrueHD/FLAC 5.1 audio
  or no seek index goes to the server at once (a `format` failure, once per episode), with a
  message saying why.
- **HLS and OCR** (`session.ts`, `web-playback-plan.web.ts`, `web-video-player.ts`,
  `MpvPlayer.types.ts`, MPL-2.0): a converted stream's playlist plays as HLS and its session is
  kept alive; ready OCR tracks of image subtitles are added as text tracks while playing.
- **Review fixes:** the audio track in the profile's language is asked for and converted when the
  TV can't play it; the audio menu of a converted stream asks the server (`PATCH`); the session
  ends when the player leaves and stops on `SESSION_ENDED`; the server check reads the status's
  `capabilities.serverConversion` first, keeps a "no" 10 minutes and a "yes" an hour; OCR tracks
  are listed without their text (each ready track read once) and other files' events are left
  alone; the profile is sent from LG webOS only; libass re-reads a track at most every 2 s.
- **Forced conversion** (`web-playback-plan.web.ts`, `player-screen.tsx`, `player-next-stream.tsx`,
  `direct-stream-format.ts`): when the TV can't decode what the server sent, the same release is
  asked for once more, converted (`quality: "auto"`, `originalStalled`), before the error; with a
  converting server the error no longer says the server can't transcode streams.
- **Audio renditions** (`use-mpv-player.ts`): a converted stream's audio menu switches the
  player's own rendition of the chosen track (the server's playlist marks the file's default
  DEFAULT), and asks the server again only when the player doesn't list the renditions.
- **Converted stream requests** (`web-playback-plan.web.ts`): a converted stream plays through
  hls.js with the client identity headers on every playlist and segment request (the session's
  token is bound to the TV's client id, which the TV's own HLS player can't send).
- **The webOS TV Simulator** (`server-conversion.ts`): recognised by its device info (a simulator
  model, e.g. `WEBOS26_SIMULATOR`) or its user agent; with a
  converting server, debrid starts ask for the server's decision with a declared browser profile
  (no MKV, hls.js), so it plays the server's HLS. Never active on a TV.
- **Server 1.3.0** (`web-playback-plan.web.ts`, `use-mpv-player.ts`, `session.ts`, `player-screen.tsx`):
  a converted stream plays with the TV's own HLS player (the session's token alone is accepted),
  hls.js with headers only without native HLS (the simulator); on native HLS another audio track
  is asked from the server (`PATCH` and reload). A start the server stopped because the TV's own
  session ended (`status: "stopped"`) goes back without an error.
- Tests in `tests/server-conversion.test.ts`; doc in `docs/features/server-conversion.md`.
