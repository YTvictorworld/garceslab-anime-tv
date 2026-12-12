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

Without a debrid service set up on the server, an episode can't be streamed: the card says
*"Streaming needs a debrid service set up on the Garceslab Anime server."*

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
