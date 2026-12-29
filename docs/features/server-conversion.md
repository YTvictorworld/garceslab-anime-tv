# Releases the server converts for the TV
<!-- summary: The TV's part of the server's video conversion (server #100, PR 3): it keeps playing the debrid link as it is and hands a release to the server only when this TV can't play it (Hi10p, DTS/TrueHD/FLAC 5.1 audio only, no seek index); the server decides, a converted stream plays as HLS, and text read from image subtitles (OCR) shows as a subtitle track -->

The TV plays a debrid release straight from its link ([direct play](direct-play.md)). With a
server that has video conversion (server ≥ 1.3.0, issue #100), a release this TV can't play as it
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
- **If the TV still can't play what the server sent** (the server's table said the original
  plays, or its first conversion failed to decode), the same release is asked for once more,
  converted whatever the table says ("This TV couldn't play the server's stream. The server
  converts it."; a start with `quality: "auto"` and `originalStalled: true`). Only after that the
  error shows: "The TV couldn't play this episode (…), even converted by the server. Try again,
  pick another release, or go back." With an older server the old message stays (the server
  can't convert streams there).
- The server's message about a lower quality or a step down shows once when a converted stream
  starts. Its errors (all conversions busy, too hot, conversion off) are shown as the server
  words them; none names the debrid service.
- **Image subtitles (PGS):** when the server has read their text (OCR), "English (OCR, automatic)"
  appears in the subtitle list once it is ready, after the file's tracks (direct play and
  converted streams).
- **Audio:** a converted stream starts with the audio track in your profile's language; the audio
  menu lists the file's tracks, and picking another one has the server convert that one and
  continue where you were. A release whose track in your language the TV can't play (Japanese
  DTS next to an English dub, say) is converted rather than played with the dub.
- With an older server, everything works as before: the relay, and the error with "pick another
  release".

## How it works

- Every debrid start from LG webOS sends `clientProfile: {"preset": "lg-webos", "model": "<TV
  model>"}` (a Samsung Tizen build sends none). The server replaces it with its own LG webOS
  table, and uses it to rank releases; older servers ignore it.
- Whether the server has the playback decision: the status's `capabilities.serverConversion`
  (server ≥ 1.3.0); a status without it falls back to `GET /api/v1/playback/network` (answers
  only on servers with the conversion). Asked when the app connects; a "no" is kept 10 minutes, a "yes" an hour,
  and both are asked again when the server is reachable again.
- **Audio in your language:** direct play finds the audio track in the profile's language. A
  start through the server asks for it (`audioTrack`, the Matroska track number). When the TV
  can't play that track (Japanese DTS next to an English AAC dub, say), the release goes to the
  server too, instead of the player falling back to the dub.
- Direct play reads the file's header as before. When it shows one of the reasons above and the
  server has the decision, the session reports a `format` failure; the player starts the same
  release and file again through the server (`direct-play-policy.ts`, once per episode).
- A start through the server asks for `playbackType: "browser"` (the server's decision) instead
  of `nativeplayer` (the relay) when the server has it. The server answers with its usual
  "open-and-await" and "watch" events: the relayed original, or the session's HLS playlist
  (`/api/v1/playback/hls/<session>/master.m3u8?token=…`). The TV plays it with its own HLS
  player (lighter on a weak TV): the server accepts the session's token in the URL alone (no
  header, no cookie; child playlists and segments carry it). Where the browser has no native HLS
  (the simulator), hls.js plays it with the client identity headers. If the TV's own player fails
  on it (a format error, or a network error at the very start: some webOS versions reportedly
  refuse native HLS), it is played once more with hls.js from where it failed, before the forced
  conversion, and the episode's next converted stream goes straight to hls.js; a network error
  later (a Wi-Fi cut) shows as for any stream. The log says which player played it. The file's audio tracks
  (and the "silent FLAC 5.1" fallback) are left out for a converted stream: its renditions are the
  server's, not the file's.
- While a converted stream plays, the TV checks in with `GET /api/v1/playback/sessions/<id>` every
  30 s (the server ends a session after 60 s without requests; the TV's HLS player may stop
  fetching while paused). Leaving the player ends it (`DELETE`), and it isn't kept for
  "Continue". When the server says the session is over (`SESSION_ENDED`), the checks stop and
  the message is shown. A converted stream's events go out as a debrid stream's.
- **The audio menu of a converted stream** lists the file's tracks from the session. The server
  puts the chosen track first in the master playlist, as its only DEFAULT and AUTOSELECT
  rendition. On the TV's own HLS player, choosing another track sends `PATCH
  /api/v1/playback/sessions/<id> {audioTrack}` and loads the session's new playlist at the same
  position. With hls.js (the simulator), the player switches to the rendition of that track
  itself.
- **A start the server stopped** because this TV's own session ended (`debrid-stream-state`
  `status: "stopped"`) isn't an error: the loading screen goes back without a message.
- OCR tracks: `GET /api/v1/playback/ocr` (`?session=<id>` for a converted stream; direct play
  without it), without the text, when the stream starts, when the server's `playback-ocr` event
  says a track of this file changed (other files' events are left alone once this file's key is
  known), every minute while one is being read, and a minute after a failed request. A ready
  track's text is asked for once (`GET /api/v1/playback/ocr/<id>`), and the track is added once, as a text track (numbered from 80000, apart from the file's tracks);
  the web player lists tracks added while playing (`subscribeTracks`).

## In the webOS TV Simulator

LG's webOS TV Simulator (Electron) can't open an MKV in `<video>` and has no native HLS. The app
finds it by its device info (`webOSSystem.deviceInfo` / `PalmSystem.deviceInfo` name a simulator
model, e.g. `WEBOS26_SIMULATOR`; recent simulators give the app a real TV's user agent), or by a
`webos-simulator` user agent. With a server that converts, the app there:

- never plays the debrid link itself: every debrid start asks for the server's decision
  (`playbackType: "browser"`);
- declares a browser profile instead of the TV's preset (`preset: "browser"`: MP4 and HLS, no
  MKV; H.264 up to High 8-bit; AAC, Opus, FLAC and MP3; HLS through hls.js), so the server
  repackages or converts the release to HLS (video copied when H.264, HEVC converted; AC-3,
  E-AC-3, DTS converted to AAC);
- plays that HLS with hls.js (its client identity headers go with every request), because the
  simulator has no native HLS; a TV keeps its own HLS player. hls.js was already part of the app
  (online streams and the library transcode), so the TV's bundle doesn't grow.

Subtitles (the server's side channel, libass), the translated track, seeking, pausing and the
audio menu (`PATCH` and reload) work the same as on the TV. To try it: run the simulator against
a server ≥ 1.3.0, open an episode: the log says `playbackType=browser`, and the player plays
the server's HLS.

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

## Server version

All of this needs server ≥ 1.3.0; with an older server the TV behaves as before.
