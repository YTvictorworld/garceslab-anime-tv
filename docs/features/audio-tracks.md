# Audio: which track starts
<!-- summary: Which audio track starts: the preferred language over the file's default, unplayable tracks skipped, when the choice is made and when a manual choice is kept -->

When an episode starts, the TV switches to the audio track in the profile's preferred
language by itself. This page explains which track, and when the choice is made. It applies to
every way the TV plays an episode: debrid direct play, streams relayed through the server,
library files and online streams. Subtitles have their own page: [subtitles.md](subtitles.md).

## The rule

1. The profile's **Preferred Audio Languages** (a comma-separated list, default
   `jpn, jp, ja, japanese`) are tried in order. The first language in the list that the file
   has wins, **whatever track the file marks as default**. A "DUAL" release whose English
   track comes first and is the default starts in Japanese when Japanese is preferred.
2. Tracks the TV plays no (or partial) sound for are skipped (LG TVs and FLAC with more than
   two channels, see [direct-play.md](direct-play.md)); the next track in a preferred language is
   used instead.
3. If no track is in a preferred language, the TV keeps the track it started on (the file's
   default).
4. Languages are matched the same way as for subtitles (codes, IETF tags such as `ja-JP` and
   names such as "Japanese", as whole words; `jp` counts as Japanese). Forced and signs & songs
   are subtitle notions and don't apply to audio; a region in the list only orders the choice.

## When the choice is made

The player doesn't know all its audio tracks at once. In direct play it lists the MKV's
subtitle tracks before the video has its metadata (no audio track yet), the TV can add audio
tracks one at a time, and their languages can arrive after the tracks. So the choice is made:

- when audio tracks appear, and again whenever they change (more tracks, a language or a name
  becomes known);
- again when the profile's preferences arrive or change while the episode plays (the profile
  sync can finish after playback started);
- once more when playback is ready, in case the TV ignored a switch made while it was loading;
- from scratch for a new episode or when the source URL changes (direct play -> through the
  server).

Once you pick an audio track in the player, the TV leaves your choice alone for the rest of the
episode.

Before issue #40 the choice was made only once, on the first track list the player reported.
In direct play that list had the subtitles but no audio track yet, so nothing was chosen and the
file's default (English on "DUAL" releases) played.

## Code and tests

- `src/features/player/domain/track-matching.ts`: `chooseAudioTrack` (the choice) and
  `createAudioAutoSelect` (when it runs), next to the subtitle ones.
- `src/features/player/presentation/hooks/use-mpv-player.ts`: applies it to the player, reads the tracks back after a
  switch, and marks a track picked in the player as the viewer's choice.
- `modules/expo-mpv-player/src/web/web-video-player.ts` and `web/audio-tracks.ts`: how the web
  player lists the TV's audio tracks and matches them with the file's.
- `tests/audio-auto-select.test.ts`: the One Piece DUAL release (`en:eac3` default, `ja:aac`),
  the Bleach five-audio release, tracks before audio, tracks added one at a time, languages
  known late, late preferences, a manual choice, no Japanese track, a silent FLAC track.
