# Direct play of debrid streams
<!-- summary: Direct play of debrid streams, subtitles read from the MKV, retries, up to three viewers -->

Debrid (TorBox) streams play **directly** on the TV: the server only resolves the link, and the
TV's `<video>` plays it, with the MKV's own subtitles read on the TV. Because the server never
relays the video, **up to three TVs can watch at the same time**, each with its own profile and
progress. Library files and online streams play as before; the server's own torrent
streaming (from peers) is parked, see [Streaming: debrid only](streaming.md). The server side
(viewer sessions, "Now watching", limits) is in the server's
[docs/features/phase2-direct-play.md](https://github.com/YTvictorworld/garceslab-anime-server/blob/main/docs/features/phase2-direct-play.md).

## How a stream starts

1. The app starts the debrid stream with the `externalPlayerLink` playback type. The server
   takes a **viewing slot** for this TV, resolves the TorBox link (with subtitle-aware
   auto-select) and sends it, and the stream's status, to this TV only.
2. When all slots are taken, the episode card says *"All 3 viewing slots are in use (Ana, Bob
   and Carl). Try again when someone stops watching."*
3. The TV reads the file's header (tracks, Cues, chapters) and the link goes straight into
   the TV's `<video>`. While it loads, the first lines of the subtitles you will see are read,
   and the episode starts with them on screen (at most 1.5 s later than it could, see
   *Subtitles from the first frame*). The other subtitles and the fonts are read after the
   first frame.
4. Progress is saved per profile (watching status, continuity every 15 s, the episode marked
   watched at its credits or 85 %, whichever comes first). Leaving the player frees the slot.

## Subtitles, fonts and audio

- **Subtitles** are read on the TV from the MKV with HTTP Range requests (`src/features/direct-play/domain/mkv/`):
  the header (Tracks, Cues) first, then only the subtitle blocks. The subtitle reads (not the
  header's, see *How fast a stream starts*) are paced: TorBox's CDN answers 429 to
  clients that send many requests while a video streams, so reads are few and large (blocks
  merged when less than 2 MiB apart, at most 6 MiB a read), one at a time and at least 1 s
  apart. The lines near the playhead come first; the rest follows in the background. 429/503
  answers back off quietly (Retry-After, or 2 s up to 60 s).
- **Order of the reads:** the playhead's lines (from 10 s behind it to 90 s ahead), then, in the
  background, the rest of the file forward to the end, then the lines before the playhead, from
  the nearest back to the start. The backward pass merges blocks with the same caps as the
  forward one (each read grows back from the latest unread line while the gap stays under
  2 MiB and the read under 6 MiB), so resuming mid-file costs about as many reads as starting at
  0. Before, it read about one block per request: ~1,200 requests instead of ~66 when resuming
  at 10 min on a 16-track episode (issue #50). Every background read waits its pause (2 s) and is
  planned again after it, so a seek reads the new playhead's lines first, and nothing is read in
  the background while the video buffers or seeks.
- **Finding a subtitle block:** the Cues give each block's cluster and its offset from the
  start of the cluster's data, which comes after the cluster's header (4 to 12 bytes). A read
  that starts past the cluster's start can't see that header, so its length is guessed: a
  candidate counts only when a complete SimpleBlock or BlockGroup of the cue's track starts
  there (a BlockGroup holding only BlockGroup children that fill it exactly), a guess is kept for
  the cluster only when exactly one length fits and is forgotten as soon as another block
  doesn't match it, and when the guess is not clear the cluster's header is read (one 12-byte
  read). Without that, the end of a video frame that happened to look like a BlockGroup header
  made a whole cluster's other lines disappear, one line on every track (issue #44).
  Blocks given up on are counted (`dropped`, "N blocks LOST" in Playback stats) and should
  stay 0.
- **Fonts** (the Attachments element, often 10–20 MiB on a WEB-DL) are read in 6 MiB reads on the
  same paced queue, right after the playhead's subtitle read, and handed to libass as they
  arrive; lines drawn before them use libass's default font.
- **ASS** is drawn with JASSUB/libass and the file's own fonts; SRT as text. Image subtitles
  (PGS) are not read in direct play.
- **CORS:** reads use `fetch`; if the CDN doesn't allow the app's origin, they go through the
  app's JS service.
- **Audio** tracks are listed from the header and switched with the `<video>`'s `audioTracks`.

## How fast a stream starts

From the link to the first frame, only two things are on the way: reading the file's header,
and the `<video>` loading the link (issue #53).

- **The header** is read without pacing, before the `<video>` streams anything: the first
  256 KiB (EBML header, SeekHead, Info, Tracks), then **in parallel** the Cues (where the
  SeekHead says, 512 KiB, which holds most Cues whole) and 64 KiB after the attachments
  (chapters and the first cluster). Each byte is read once. On a CR WEB-DL muxed by mkvmerge
  (16 ASS tracks, 13 MiB of fonts, Cues at the end) that is **3 requests in 2 round trips**,
  ~0.3 s over a 120 ms link. Each header read still waits and retries on 429/503.
- **The first subtitle lines** are read while the `<video>` loads, in a few small reads, and
  play waits for them, capped (next section). Nothing else waits.
- **The other subtitle and font reads wait for the first frame** (the `<video>`'s `playing`;
  or `canplay` when it stays paused and no start is held; at most 8 s after the `<video>` got
  the link). Their reads would share the connection with the `<video>`'s first seconds. They
  then go out on the paced queue: the playhead's lines first, the fonts right after.
- **Before:** the header went through the subtitle reader's queue, one small read at a time,
  1 s apart: 7 requests (the header and the Cues each read twice) and ~6 s over the same link
  before the `<video>` got the link, and two 6 MiB subtitle reads then competed with its first
  seconds.

**Timings.** Playback stats (Info key) show the start in four lines, and the log has one
`Direct play startup` line per start (milliseconds, never the link), ending with the same
first-subtitles step:

```
startup: link → first frame 3.00 s (link → player 0.40 s, header 0.36 s (3 reads, 352 KiB), → <video> 0.04 s, <video> load → first frame 2.20 s); CDN requests before it: 10
startup steps (from link): player +0.40 s, EBML +0.60 s, SeekHead +0.60 s, Tracks +0.60 s, Cues +0.75 s, header done +0.76 s, source to <video> +0.80 s, loadstart +0.85 s, loadedmetadata +1.90 s, canplay +2.80 s, first frame +3.00 s, t>0 +3.25 s
after the first frame (from link): subtitle reads +3.00 s, first subtitle lines +1.18 s, fonts read +6.10 s, fonts to libass +6.10 s
first subtitles ready 1180 ms (waited 0 ms / cap 1500 ms), 7 lines in 7 reads
```

*link* is when the server's link reached the app; *player* when the player started the
session (the player screen opening); *source to `<video>`* when the `<video>` got the link;
*first frame* the `<video>`'s `playing` event; *t>0* the first `timeupdate` past 0. *CDN
requests before it* counts the app's own range reads (not the `<video>`'s). No server request
is on the way: the resume position, preferences and episode data are fetched by the player
without holding the `<video>` back.

## Subtitles from the first frame

Before, every subtitle read waited for the first frame, so a line in the first second (a cold
open), or one already on screen where *Continue watching* resumes, appeared about a second late
or not at all (issue #58). Now:

- **Where playback starts:** the stream's own position (a retry), otherwise the resume point
  from the watch history, with the same rule the player uses. Streams started from *Continue
  watching* carry no position of their own, so the player used to resume by seeking once
  playing; the first build of this change then read the first lines at 0 s instead of the resume
  point (on a release that opens with the OP: "0 lines in 0 reads"). Now the `<video>` starts at
  the resume point directly and the lines are read there.
- **Right after the header**, while the `<video>` loads, the TV reads the lines of the first
  **20 s** from where playback starts (the beginning, or the resume point; a line that started
  just before and is still on screen counts, by its Cues duration). The Cues the header read
  already has say where each line is, so only those blocks are read: the track that will be
  shown (the preferred language, or the first full track, as the player picks it), plus other
  tracks' lines that sit right next to them. Blocks less than 256 KiB apart share a read, at
  most 8 reads, 3 at a time, with the header's unpaced reader (each read still retried on
  429/503). On a ~1 MB/s WEB-DL that is ~7 reads and ~14 KiB, ready ~0.36 s after the header
  over a 120 ms link; the `<video>` usually needs 1–2 s more to be able to play.
- **Play waits for them, with a hard cap.** The `<video>` loads and buffers as usual; only the
  start of playback waits until the lines are handed to the player, and at most
  **1.5 s** (`FIRST_SUBTITLES_CAP_MS` in `src/lib/player/direct-play-first-subtitles.ts`) after
  the `<video>` could start on its own (`canplay`). If they are not in by then, the episode
  starts without them, as before. If `canplay` doesn't come 4 s after the hold began, it
  starts anyway. Pressing play or pause ends the wait at once.
- **No wait at all** with subtitles off, no text subtitle track, a file whose Cues don't index
  the subtitles, or autoplay off.
- **Fonts:** when the shown track is ASS and the file's fonts are **8 MiB or less**, they are
  read along with the first lines and play waits for them within the same cap. Bigger font sets
  (a CR WEB-DL's ~13 MiB) would compete with the `<video>`'s first seconds, so they are still
  read after the first frame: the first lines use libass's default font, then switch.
- **Everything else is as before:** the rest of the subtitles and the fonts are read after the
  first frame, paced, in the background (the usual reads start after the first window, so no
  byte is read twice). After a seek, the new position's lines come first on the paced queue
  (play is not held). A retry with a fresh link, and the relay service (CORS), start the same
  way at their position.

Playback stats show `first subtitles ready X ms (waited Y ms / cap Z ms), track #7 es-419 at
600-620 s: 5 lines in 2 reads`. X is from the link. The cap counts from `canplay`, so X can be
above the cap while Y, how long play was really held after the video could have started, is 0.
The line says *cap reached* when play started without them; *no line of the track in it (next
at 95.0 s)* when the window has nothing to read (an opening without dialogue); or *no wait
(subtitles off)* and the like.

## When direct play fails

If the TV can't play the link or read the file's header, it asks the server for a **fresh link**
to the same release and file and plays it directly again, **up to 3 times** (2 s, 4 s and 8 s
apart, longer while the CDN asks to back off), showing *"Retrying direct play (2/3)…"*. A retry
reuses this TV's slot. Only after the third failed retry does the same release start through
the server (*"Playing through the server instead."*). Decode errors (which a fresh link can't
fix) go to the server at once. A failure later in the episode retries the same way at its
position, then offers **Retry via server**. Subtitle reads that are rate-limited only show a
message; the video keeps playing.

If the server ends the slot (*Stop* in the web's **Now watching**, or the same profile starting
elsewhere), the player closes with a message.

## Diagnostics

**Playback stats** (Info key) show a direct-play panel for support: retry count and last
failure, reader path, codecs, CDN requests and 429/503 answers, subtitle tracks and lines read,
fonts, audio tracks and buffered ranges. The same summary goes to the debug log. It never
contains the link.

## Build options

| Variable (build time) | Effect |
|---|---|
| `EXPO_PUBLIC_DIRECT_PLAY=0` | every debrid stream goes through the server (one viewer at a time) |
| `EXPO_PUBLIC_DIRECT_PLAY_MIN_GAP_MS` | minimum gap between subtitle and font reads (default 1000; the header isn't paced) |
| `EXPO_PUBLIC_DIRECT_PLAY_TEST=1` (or an app id containing `directtest`) | test build with a loud failure dialog |

## Code and tests

The direct play feature, `src/features/direct-play/` (refactor step T-08): its rules in
`domain/` (`direct-play-policy.ts`: retries and failure causes; `direct-play-startup.ts`: the
startup timings; `direct-play-diagnostics.ts`: what the diagnostics panel shows;
`direct-play-readers.ts`: the header and subtitle readers; `mkv/`: the MKV reader, with its own
copies of the server's MKV metadata and the player's subtitle line in `mkv/mkv-types.ts`), the
session in `infrastructure/direct-play-session.ts`, reached through the port in
`application/ports.ts` (filled by `src/composition/providers/direct-play-provider.tsx`), and the panel
itself in `presentation/` (`tv-direct-play-diagnostics.tsx`, which the player places). The rest
is still in `src/lib/player/` (the [player code map](player-code.md#still-in-srclibplayer) says why
for each file):
`direct-play-first-subtitles.ts` (the first lines before play), the web player's start hold
(`modules/expo-mpv-player/src/web/start-hold.ts`). Tests:
`tests/direct-play-*.test.ts` (`direct-play-startup.test.ts`: the startup plan, with a CDN of
fixed latency; `direct-play-startup-timing.test.ts`: the timing lines;
`direct-play-first-subtitles.test.ts`: the first lines before play, the cap and the hold),
`tests/mkv-subtitles.test.ts` (fixtures from `tests/fixtures/mkv/make-fixtures.sh`),
`tests/mkv-subtitle-cluster-header.test.ts` and `tests/mkv-subtitle-backfill.test.ts` (Matroska
files built in the test),
`tests/card-start-race.test.ts`, `tests/direct-play-types.test.ts` (the own types fit the
originals both ways).

To check a real file on your machine (skipped otherwise, and in CI; never commit the file), run
`MKV_SUBTITLE_CHECK_FILE=/path/to/file.mkv npm test`: `tests/mkv-subtitles-local-file.test.ts`
reads every subtitle block of the file's clusters directly and checks that the Cues reader,
played from the start, returns all of them. A prefix of a release (its first bytes) works too;
the Cues are then rebuilt from the clusters.
