# Stream start code map
<!-- summary: Where the stream start's code lives after the refactor (T-09): the stream-start feature's rules, what is still in src/components/features/torrentstream, and why -->

Starting a torrent or debrid stream (the release picker, the file chooser, the start's steps
and the server's answers) is being moved into a feature folder, `src/features/stream-start/`
(refactor step T-09, [architecture overview](../architecture/overview.md)). Nothing changes for
people using the app; what the stream start does is described in [streaming](streaming.md).

Other code uses it only through `@/features/stream-start` (its `index.ts`), which re-exports
`contracts/`.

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

## Still outside the feature

The start itself and its screens are still where they were:
`src/components/features/torrentstream/` (the controller `use-torrent-stream-controller.ts`, the
automatic release check `use-playable-auto-release.ts`, the anime page's section
`anime-entry-torrent-stream-section.tsx`, the list `torrent-stream-view.tsx`, the phone picker
sheet, the player's next-episode stream `player-next-stream.tsx`), the TV picker drawer
(`src/components/tv/tv-torrent-stream-picker-drawer.tsx`) and the Continue watching starter
(`src/components/tv/tv-continue-stream-starter.tsx`). About 4,000 lines. They wait because:

- **The controller and the release check call the server directly** (the torrent search,
  debrid and torrent-stream hooks, the provider extensions, the client id, `buildSeaQuery`).
  In the feature they belong in `application/`, which reaches the server only through a port;
  that port (hooks in a fixed object, as the player's) and its `infrastructure/` implementation
  have to be written first.
- **The screens pass the server's objects to components that stay outside the feature** (the
  anime page's episode list and cards, `episode-card-list.tsx`, `tv-episode-card.tsx`,
  `anime-entry-library-view.tsx`, `tv-watched-eye.tsx`) and back to the server's hooks.
  `presentation/` can't import the generated types, and the feature's own narrower types can't
  be handed to those components or hooks without casts. They move once those components have
  moved too (or take the feature's types), so the types change once.
- **The session state** (`src/lib/player/session-state.ts`) that the start writes and the
  player reads is built from the server's types; it moves with them.

Nothing is lost meanwhile: they use the rules above through `@/features/stream-start`.
