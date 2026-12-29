# Stream start code map
<!-- summary: Where the stream start's code lives after the refactor (T-09): the stream-start feature's rules, and the anime page's Torrents tab, which lives in features/anime-entry -->

Starting a torrent or debrid stream (the release picker, the file chooser, the start's steps
and the server's answers) is being moved into a feature folder, `src/features/stream-start/`
(refactor step T-09, [architecture overview](../architecture/overview.md)). Nothing changes for
people using the app; what the stream start does is described in [streaming](streaming.md).

Other code uses it only through `@/features/stream-start` (its `index.ts`), which re-exports
`contracts/` and `presentation/public.ts`.

## `domain/`: the rules (plain TypeScript)

No React, React Native, Expo or API imports; `node --test` loads these files directly.

| File | What it decides |
|---|---|
| `stream-start.ts` | which start is current (each start has an id), whether a start may begin, the last start failure the player reads for its server fallback, and what to do with a late answer from an earlier start (#120) |
| `stream-start-steps.ts` | the plain step names ("Searching for a release...", "Downloading... 45%", "Preparing..."), never the service's name |
| `episode-not-found.ts` | whether a failed start means "no release of this episode" (a structured code if the server sends one, else its "no torrents found" text), whether the release search for the episode came back empty, the card's words, and the card's shared state (open, OK, *Try again* with the same start) |
| `file-chooser-state.ts` | what the file chooser says when a release has no files to list ("not ready yet" with *Play anyway* and *Auto-select*, an error with *Retry* only when the server says it can work) |
| `auto-select-ranking.ts` | the server's stream auto-select redone on the TV (the same searches, filters and scores), and the release to start instead when the one it would take has audio the TV can't play |
| `release-audio.ts` | audio a release's name says the TV can't play (FLAC) |
| `torrent-stream-picker-utils.ts` | the file chooser's file ids, "same release", what OK does in the picker, and when "download the missing episodes" is offered |
| `tv-continue-start.ts` | how a Continue watching card's start ends (playing, the release list opened, failed, stalled) and what the card says meanwhile |
| `stream-types.ts` | see the port below |
| `release-types.ts` | the feature's own copies of the server's types the rules read (a release, its parsed name, the anime, the file lists) |

The server's generated types stay out of `domain/`: the rules declare their own copies with the
fields they read (`release-types.ts`, and the auto-select profile, search and answer in
`auto-select-ranking.ts`), and the code that has the server's data passes it in;
`tests/stream-start-types.test.ts` makes `npm run typecheck` check that both still match. The
search is generic over the release and anime types, so the caller gets the server's own objects
back.

The server's error fields (`errorCode`, `retryable`, `details`) and the filter that keeps the
debrid service's name out of messages are read by `src/shared/utils/server-errors.ts`, which the
API client, the WebSocket events, the player and the stream start all use.

## The port: how the stream start reaches the server

| File | What it does |
|---|---|
| `application/ports.ts` | what the stream start needs from outside (`StreamStartPorts`): the live connection, the anime's episodes, the torrent providers, the torrent search, a release's files, starting and stopping a debrid stream, the release check's own requests and this TV's client id |
| `application/ports-context.ts` | the feature's context that holds the implementation (`useStreamStartPorts`) |
| `infrastructure/stream-start-api.ts` | the implementation (`streamStartApi`): the server's own hooks and requests, unchanged |
| `domain/stream-types.ts` | the feature's own copies of the server's objects it starts streams with (an anime, an episode, an entry, a release, a provider, a search and its answer, the start and stop requests). They keep every field the server marks as required, so they fit the server's types **both ways**: the server's data comes in and the same objects go back to the server or to code that takes the server's types, without casts. `tests/stream-start-port-types.test.ts` makes `npm run typecheck` check both directions |

`src/composition/providers/stream-start-provider.tsx` puts `streamStartApi` in the context; the
app mounts it in `app/_layout.tsx`. The port's members that wrap React Query hooks are hooks
themselves, each calling exactly the hook the stream start called before, with the same
arguments, so the queries, their keys and when they run don't change.

## `presentation/`: the controller and the screens

| File | What it does |
|---|---|
| `hooks/use-torrent-stream-controller.ts` | `useTorrentStreamController`: starts an episode's stream (auto-selected or the release and file picked), drives the release picker and the file chooser, resumes the stream the player left (webOS), stops the stream; it reaches the server only through the port |
| `hooks/use-playable-auto-release.ts` | webOS: before an auto-selected start, checks the release the server's auto-select would pick and picks one without FLAC audio instead (the port's release check requests) |
| `tv-torrent-stream-picker-drawer.tsx` | the TV release picker and file chooser (the drawer), typed with the feature's own types |
| `torrent-stream-picker-sheet.tsx` | the phone's release picker sheet (the anime page and the server download modal), typed with the feature's own types |
| `tv-continue-stream-starter.tsx` | webOS: starts an episode from a Continue watching card without opening the show (it loads the show through the port and presses the episode with the controller), and follows a start for the card (`TVStreamStartWatch`, `useStreamStartStatus`) |
| `tv-episode-not-found-card.tsx` | the TV's "Sorry, we couldn't find this episode" card, mounted once in `app/(app)/_layout.tsx`: centred, OK focused, OK and Back close it and give the focus back, *Try again* runs the same start |
| `player-next-stream.tsx` | the next episode's stream started from the player (and the player's retries through the server), with the controller; it loads the show through the port. The player's screen imports it from `@/features/stream-start` |
| `public.ts` | what code outside the feature uses (re-exported by `index.ts`): the controller, the TV picker, the phone's picker sheet, the Continue watching starter, its options (`StreamMode`, resolutions, sheet stages) and its result type |

The controller opens the stream the player left through the port (`useOpenKeptStream`), which
`src/composition/providers/stream-start-provider.tsx` fills with the player's hook: the stream
start doesn't import the player, whose screen imports the stream start (next episode).

## A start waits for the episode just left (#127)

Leaving an episode ends its viewer session on the server (`manual-tracking/cancel`). A debrid
start of the same episode sent before that request lands is cancelled with it: "Retry via server"
after a failed direct play spun forever on "Searching for a release". So the player holds that
request in the shared start gate (`src/shared/utils/start-gate.ts`, `streamStartGate.hold`), and
the controller sends a debrid start only once the gate is clear (`whenClear`, at most 5 s). The
same wait covers the next episode, direct retries and the fall back through the server.

A start that hears nothing from the server for 90 s (no step, no message) counts as failed in the
player's loading screen (`player-next-stream.tsx`): a "Couldn't start" message and back to the
anime page, instead of a spinner that never ends; the start is stopped on the server too. A quiet
`stopped` from the server counts only when the last ending request settled after the start went
out (the start's wait was cut at its cap). The delayed cancel of manual tracking after a relayed
link goes through the same gate, and a new start drops it; a link that comes with no start in
flight is ignored. The gate measures with the monotonic clock. Tests: `tests/start-gate.test.ts`.

## The anime page's Torrents tab (in `features/anime-entry`)

The anime page's section (`anime-entry-torrent-stream-section.tsx`: the anime page's stream
list, its picker and its card starts) and its episode list (`torrent-stream-view.tsx`) moved into
the anime page's feature in T-10, `src/features/anime-entry/presentation/` (the section is
exported by its `presentation/public.ts` for the phone's anime page). They could not go into this
feature in T-09: the list renders the phone's episode section
(`src/components/features/media/anime-entry-library-view.tsx`, whose action bar opens the server
download modal, which uses the stream start) and the TV episode card's eye (which imports the
player's root, whose screen imports the stream start), so inside `stream-start` both paths
closed an import cycle. In `anime-entry` neither path comes back (the stream start and the player
never import the anime page), and madge and the `.web.ts`-aware check find no cycle. The list
reads `episode.localFile`, which the anime page's own episode type copies.

They use the feature through `@/features/stream-start` (the controller, the picker drawer and
sheet, the card starts). The session state (`src/lib/player/session-state.ts`) that the start
writes and the player reads is still built from the server's types; it moves with direct play
(T-08 f), which reads it too.
