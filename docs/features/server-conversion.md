# Releases the server converts for the TV
<!-- summary: The TV's part of the server's video conversion (server #100, PR 3): it keeps playing the debrid link as it is and hands a release to the server only when this TV can't play it (Hi10p, DTS/TrueHD/FLAC 5.1 audio only, no seek index); the server decides, a converted stream plays as HLS, and text read from image subtitles (OCR) shows as a subtitle track -->

The TV plays a debrid release straight from its link ([direct play](direct-play.md)). With a
server that has video conversion (server PR #376, issue #100), a release this TV can't play as it
is no longer fails first: the server decides how to play it and converts what it must.

## What you notice

- **Most episodes: nothing changes.** The TV keeps playing the original from the link.
- **A release the TV can't play** goes to the server at once, with a short message saying why
  ("This TV can't play this release as it is (DTS 5.1 audio). The server converts it."):
  - 10-bit H.264 (Hi10p), or HEVC 4:2:2/4:4:4 or 12-bit video;
  - audio when no track of the file is one the TV plays: DTS, TrueHD, FLAC with more than two
    channels, Opus 5.1 (the TV plays AAC, AC-3 and E-AC-3, and FLAC, Opus and MP3 in stereo);
  - a file without a seek index.
- The same happens when the TV's player fails to decode a release ("Playing through the server
  instead"): the server's decision replaces the plain relay.
- The server's message about a lower quality or a step down shows once when a converted stream
  starts. Its errors (all conversions busy, too hot, conversion off) are shown as the server
  words them; none names the debrid service.
- **Image subtitles (PGS):** when the server has read their text (OCR), "English (OCR, automatic)"
  appears in the subtitle list once it is ready, after the file's tracks, during a converted
  stream.
- With an older server, everything works as before: the relay, and the error with "pick another
  release".

## How it works

- Every debrid start sends `clientProfile: {"preset": "lg-webos", "model": "<TV model>"}`. The
  server replaces it with its own LG webOS table, and uses it to rank releases; older servers
  ignore it.
- Whether the server has the playback decision is asked once per server, when the app connects
  (and again at a direct play while unknown): `GET /api/v1/playback/network` answers only on servers with #376.
- Direct play reads the file's header as before. When it shows one of the reasons above and the
  server has the decision, the session reports a `format` failure; the player starts the same
  release and file again through the server (`direct-play-policy.ts`, once per episode).
- A start through the server asks for `playbackType: "browser"` (the server's decision) instead
  of `nativeplayer` (the relay) when the server has it. The server answers with its usual
  "open-and-await" and "watch" events: the relayed original, or the session's HLS playlist
  (`/api/v1/playback/hls/<session>/master.m3u8?token=…`), which webOS plays itself.
- While a converted stream plays, the TV checks in with `GET /api/v1/playback/sessions/<id>` every
  30 s (the server ends a session after 60 s without requests; the TV's HLS player may stop
  fetching while paused). The server ends the session on the player's end event, or 60 s after
  the TV stops checking in. A converted stream's events go out as a debrid stream's.
- libass reads the translated track again when a line it already had is replaced (a burst of
  replacements is one re-read per answer); fine at the translation's pace, to watch on the TV.
- OCR tracks: `GET /api/v1/playback/ocr?session=<id>&content=1` when the stream starts, when the
  server's `playback-ocr` event says a track changed, and every minute while one is being read. A
  ready track is added once, as a text track (numbered from 80000, apart from the file's tracks);
  the web player lists tracks added while playing (`subscribeTracks`).

## Code

- `src/features/direct-play/domain/server-conversion.ts` (the profile, which audio the TV plays,
  the reasons, the HLS check), `domain/ocr-tracks.ts` (the OCR list, SRT lines, tracks added
  while playing), `domain/direct-play-policy.ts` (the `format` failure),
  `infrastructure/direct-play-session.ts` (hands the release over after the header).
- `src/lib/player/server-conversion.ts` (the server check, the start's profile, the session's
  keep-alive and notice, the OCR hook), `direct-play-mode.ts` and `direct-stream.ts` (the start's
  playback type), `web-playback-plan.web.ts` (HLS and OCR in the plan).
- `src/features/stream-start/`: the profile in the start, `player-next-stream.tsx` (the server's
  decision for a start through the server), `infrastructure/stream-start-api.ts`.
- `src/features/player/infrastructure/session.ts`: a "watch" of an HLS playlist plays as HLS.
- The web player: `modules/expo-mpv-player/src/web/web-video-player.ts` (tracks added while
  playing).

Tests: `tests/server-conversion.test.ts`.

## Not yet (server follow-ups)

- Server PR #376 isn't merged; this is built against its API as it stands.
- OCR tracks during direct play: the server lists them for "the file its direct play plays" only
  for browser starts (`PlayingFile` is recorded for `playbackType: "browser"`), so the TV asks
  for them but gets none until the server records the TV's link starts too.
- The server's translated Spanish track (`subtitleTranslation`) isn't sent with a converted
  stream's "watch" event yet.
