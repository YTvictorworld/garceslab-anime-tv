# Stream start code map
<!-- summary: Where the stream start's code lives after the refactor (T-09): the stream-start feature's rules, what is still in src/components/features/torrentstream, and why -->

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
| `stream-start-steps.ts` | the plain step names ("Searching for a release…", "Downloading… 45%", "Preparing…"), never the service's name |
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
| `player-next-stream.tsx` | the next episode's stream started from the player (and the player's retries through the server), with the controller; it loads the show through the port. The player's screen imports it from `@/features/stream-start` |
| `public.ts` | what code outside the feature uses (re-exported by `index.ts`): the controller, the TV picker, the phone's picker sheet, the Continue watching starter, its options (`StreamMode`, resolutions, sheet stages) and its result type |

The controller opens the stream the player left through the port (`useOpenKeptStream`), which
`src/composition/providers/stream-start-provider.tsx` fills with the player's hook: the stream
start doesn't import the player, whose screen imports the stream start (next episode).

## Still outside the feature

Two files stay in `src/components/features/torrentstream/`: the anime page's section
(`anime-entry-torrent-stream-section.tsx`, the anime page's stream list, its picker and its card
starts) and its episode list (`torrent-stream-view.tsx`). Tried in T-09's last part and left,
because moving them into the feature closes import cycles (madge and the `.web.ts`-aware check
both found them), and breaking those needs code of other steps to move first:

- **The phone's anime page:** the list renders the phone's episode section
  (`src/components/features/media/anime-entry-library-view.tsx`), whose action bar
  (`anime-entry-action-bar.tsx`) opens the server download modal (`server-download-modal.tsx`),
  which uses the stream start's controller and picker sheet. Inside the feature, the list would
  import the anime page and the anime page the feature: a cycle. It goes away when the anime
  page's components move into `features/anime-entry` (T-10) and one side gets the other through a
  port (for example the anime page passes its episode section in), so it is decided once.
- **The TV episode card's eye** (`src/components/tv/tv-watched-eye.tsx`, and
  `tv-episode-actions.tsx` through `src/components/tv/index.ts`) imports the player's root for its
  rules (`watchedEyeToggle`, `cardOkAction`). The player's root exports its screen, which imports
  the stream start (the next episode, the start failure rules): stream start → eye → player →
  stream start. They move with the anime page too (T-10), where they can take the player's rules
  without its screen.
- The list also reads `episode.localFile`, which `StreamEpisode` doesn't copy (the server's local
  file type is large); it would be added when the list moves.

They use the feature through `@/features/stream-start` (the controller, the picker drawer and
sheet, the card starts). The session state (`src/lib/player/session-state.ts`) that the start
writes and the player reads is still built from the server's types; it moves with direct play
(T-08 f), which reads it too.
