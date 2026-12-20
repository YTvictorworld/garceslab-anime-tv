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

The server's error fields (`errorCode`, `retryable`, `details`) and the filter that keeps the
debrid service's name out of messages are read by `src/shared/utils/server-errors.ts`, which the
API client, the WebSocket events, the player and the stream start all use.

## Still outside the feature

- **The release rules** (`auto-select-ranking.ts`, `release-audio.ts`,
  `torrent-stream-picker-utils.ts` in `src/components/features/torrentstream/`): they read the
  server's generated types, which `domain/` can't import, so they move once they declare their
  own copies of the fields they read.
- **The start itself and the screens**: the controller (`use-torrent-stream-controller.ts`), the
  automatic release choice (`use-playable-auto-release.ts`), the anime page's section, the phone
  picker sheet, the TV picker drawer (`src/components/tv/tv-torrent-stream-picker-drawer.tsx`),
  the Continue watching starter and the player's next-episode stream. See below for why they wait.
