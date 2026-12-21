# Streaming: debrid only
<!-- summary: The TV streams episodes through the debrid service (TorBox) only and never calls the server's parked peer-to-peer torrent streaming -->

The TV streams every episode through the **debrid service** (TorBox): auto-select, a
release picked by hand, the next episode from the player and *Continue watching* all start a
debrid stream, played directly on the TV ([Direct play of debrid streams](direct-play.md)) or
through the server.

The server's own **torrent streaming** (the server downloading the torrent from peers while you
watch, "torrentstream") is **parked** on the server (server issue #139): its routes answer
`501 feature_parked`. The TV never calls them:

- no start, stop, drop or preload of a torrent stream, and no "preload the next episode";
- no read of the torrent streaming settings to decide how to stream: the *Torrents* tab and the
  episode list show when debrid is set up on the server;
- no "Torrent / Debrid" switch on the show page;
- no "previous batch": the last batch a show was streamed from lived behind a torrent streaming
  route, and TorBox never used it (it can't reuse a batch file by its index);
- with no websocket (right after standby), only a debrid stream is stopped over HTTP.
- no warning about the server's mpv player ("MpvPrism"): the server always opens direct streams
  in its video core now (server #225), so the TV no longer listens for its `mpvcore` event
  (#119).

Without a debrid service set up on the server, an episode can't be streamed: the card says
*"Streaming needs a debrid service set up on the Garceslab Anime server."*

## Stream start steps

While an episode starts, the start card and the player's loading screen show the step in plain,
generic words, never the debrid service's name: **Searching for a release...**, **Adding the
release...**, **Downloading... 45%**, **Preparing...** and **Starting playback...** (three periods: webOS
draws the "…" character mid-line). A server text that says more than a step (the language wait,
"Downloading the Spanish release... 40%", or "Waiting for the release's files...") is shown as it
is, with three periods for its "…" and any service name replaced by "the debrid service".

| Before | After |
|---|---|
| <img src="../images/tv-stream-start-steps-before.webp" alt="Before: the card shows the server's text, Analyzing selected torrent with a mid-line ellipsis" width="400"/> | <img src="../images/tv-stream-start-steps.webp" alt="After: the card says Adding the release... with three periods" width="400"/> |
| <img src="../images/tv-stream-start-downloading-before.webp" alt="Before: Awaiting stream: 45%" width="400"/> | <img src="../images/tv-stream-start-downloading.webp" alt="After: Downloading... 45%" width="400"/> |

## When the episode isn't found

When no release of the episode exists (the server's auto-select found nothing: its stream state
says "Failed to select best torrent, no torrents found with any resolution" and the start request
answers 500), the TV shows a card in the middle of the screen instead of that text: a sad face,
**"Sorry, we couldn't find this episode"** and "It isn't on our servers yet. Try again later or
pick another episode.", with **OK** (focused; it closes the card and the focus goes back to where
it was, as Back does) and **Try again** (starts the same episode the same way again). The episode
card that started it says "Couldn't find this episode". The same card shows when the release list
of an episode comes back empty (not for a search the viewer typed, which keeps "No releases found
for this episode."; *Try again* searches again).

It is recognised by a structured code if the server sends one (`NO_RELEASES_FOUND` or
`NO_TORRENTS_FOUND`; it doesn't yet), otherwise by the server's "no torrents found" text. Any
other failure (sign-in, the service down, a viewing slot, a cancelled or replaced start) keeps its
own message, and a failure arriving for a start already cancelled shows no card. Only the start
that sent its request may open the card: pressing another episode forgets the earlier start's
*Try again*, and a server failure event (it carries no start id) that arrives while the new
start still runs the TV's own release check is the earlier start's and is ignored. The episode
card says "Searching for a release..." from the press until the start's own failure; before,
pressing a second episode right after one that wasn't found failed it at once with the first
one's message (the card's watcher read the error of its first render, still the old one). The card uses
plain ASCII and the app's icon font (no emoji), and never names the service. Code:
`domain/episode-not-found.ts` and `presentation/tv-episode-not-found-card.tsx`
([code map](stream-start-code.md)); tests in `tests/episode-not-found.test.ts`.

<img src="../images/tv-episode-not-found.webp" alt="The card: a sad face, Sorry, we couldn't find this episode, with OK and Try again" width="800"/>

Before, the card showed the server's raw text instead ("no torrents found"):

<img src="../images/tv-episode-not-found-before.webp" alt="Before: the episode card says no torrents found" width="400"/>

## When a start is replaced

Every start gets an id; only the start in flight may change what the screens show (TV #120).
The server's answer to an older start (cancelled, replaced by a newer press, or already playing)
is ignored, so it can't clear the newer start or show an error over it. When the server itself
says the start was replaced (`STREAM_START_SUPERSEDED`) or the device's viewing session ended
(`STREAM_START_SESSION_ENDED`), the start ends quietly, without an error. A cancel that answers
after a new start began leaves the new start alone.

## The server's error codes

The server's errors can carry a machine code (`errorCode`), whether another try can work
(`retryable`) and `details` (server issue #14; TV #19). The TV reads them, and still reads the
code at the start of older texts (`LANES_FULL: …`), so both kinds of server work.

- **No pointless retries:** an error with `retryable: false` is never tried again on its own.
  When a direct-play retry's start is refused that way (no sources, the debrid service not signed
  in), the player doesn't send the episode through the server too; it says it couldn't start.
  Only the retry's own start counts: a refusal of another start (an earlier episode, a start from
  the anime page in the last 30 s) doesn't stop the fallback through the server.
- **No service name:** messages never name the debrid service the server uses; the TV replaces
  any name that slips through with "the debrid service".

- **Too many searches:** when the search service limits the searches, the start says "Too many
  searches right now. Wait a minute and try again." (on the episode card, not the not-found card).
  It is read from the server's `SEARCH_RATE_LIMITED` code, or from an older server's raw text with
  `RATE_LIMIT_EXCEEDED` or `status:429`. The TV's own release check stops a search source's
  remaining resolutions after an error (a 429, a 500) instead of sending three more searches; an
  empty answer still goes on to the next resolution.
- **No internal dumps:** a start failure whose text is an internal dump (`promise rejected:`,
  `map[`, a panic) shows "Something went wrong starting this episode. Try again."; the raw text
  stays in the debug log. Code: `startErrorText` in `src/shared/utils/server-errors.ts`; tests in
  `tests/start-error-text.test.ts`.

### When a release's files can't be listed

Picking a release by hand opens the file chooser. When it has no files to show, it says why, in
the server's words (server issue #151):

- **The release isn't ready yet** (`FILE_LIST_PENDING`, typically a release the debrid service
  hasn't cached): the server's text, and when it says the release can still play
  (`details.canStartWithoutFile`), **Play anyway** (starts this release without picking a file;
  the server picks the episode's file once the files are known) and **Auto-select** (the best
  release for the episode instead). **Retry** asks again; while it asks, the button says
  "Retrying…" with a spinner and presses do nothing. It keeps the remote's focus (it is marked
  busy, never disabled: on webOS a disabled focused button can lose focus and strand the arrows).
- **No files to list** (an empty list): "No video files found in this release yet." The release
  holds no video file, or, on a server from before #151, its files aren't known yet (such a server
  answers an empty list instead of "not ready"), so the text doesn't say there are none for good.
- **Any other error** (`DEBRID_ERROR`, `INVALID_TORRENT`, …): the server's text, with **Retry**
  only when the server says it can work.

This is the TV's file chooser. On the TV the file list's error is not shown as a toast as well;
the phone's picker sheet doesn't show these messages, so it keeps the error toast.

| Before | After |
|---|---|
| <img src="../images/tv-file-chooser-not-ready-before.webp" alt="Before: No files found inside this release, and a Server Error toast" width="400"/> | <img src="../images/tv-file-chooser-not-ready.webp" alt="After: the server's text with Play anyway, Auto-select and Retry" width="400"/> |

## What still reads torrent streaming data

- **"Include in library"** of the torrent streaming settings still decides whether *Continue
  watching* episodes that aren't in the library open on the stream view, which plays them
  through debrid. The server keeps loading and saving these settings after parking.
- The player still listens for the server's torrent streaming events (download stats, the
  "ready" event). They no longer come, so the download stats pill never shows. These listeners
  only receive; they go when the stream start code is rewritten.

## Tests

`tests/no-torrentstream.test.ts` reads the torrent streaming routes from the generated
endpoints and fails if the player, anything it imports, or any other file of the app refers to
one of them.
