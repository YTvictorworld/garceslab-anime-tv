# Player code map
<!-- summary: Where the player's code lives after the refactor (T-08): the player feature's layers, what is still in src/lib/player, and why -->

The player is being split into a feature folder, `src/features/player/` (refactor step T-08,
[architecture overview](../architecture/overview.md)). Nothing changes for people using the app;
this page says where each part of the player now lives. The behaviour of each part is described
in its own page: [episode progress](episode-progress.md), [episode tags and up next](episode-tags.md),
[subtitles](subtitles.md), [audio tracks](audio-tracks.md), [direct play](direct-play.md) and
[streaming](streaming.md).

## The player feature

Other code uses the player only through `@/features/player` (its `index.ts`), which re-exports
`contracts/`.

### `domain/`: the rules (plain TypeScript)

No React, React Native, Expo or API imports; `node --test` loads these files directly.

| File | What it decides |
|---|---|
| `chapter-types.ts` | which chapters are an opening, an ending, a recap or a preview, from their names |
| `completion-save-queue.ts` | the queue that keeps saving a finished episode until the server confirms it |
| `kept-stream.ts` | the stream the player keeps open after Back, and when it ends |
| `mark-watched.ts` | when an episode counts as watched, the mark-watched prompt and the watched eye |
| `online-proxy.ts` | which online stream URLs go through the server's proxy |
| `player-prefs-sync.ts` | which player preferences follow the profile, and the sync with the server (with the player's copy of the server's type) |
| `resume-position.ts` | where an episode resumes, from the watch history (the player's own copy of the server's watch history type) |
| `scrub.ts` | seeking with the remote (hold to scrub, commit) |
| `stream-telemetry.ts` | the torrent stats line of the controls |
| `subtitle-defaults.ts` | the default subtitle languages and the old-default migration |
| `track-matching.ts` | which audio and subtitle tracks the player picks |
| `up-next.ts`, `up-next-countdown.ts` | when the Up next card shows, and its countdown |

The server's generated types stay out of `domain/`: where a rule needs one, it declares its own
copy with the fields it reads (`WatchHistory`, `TorrentStatus`, `TVPlayerPrefs`), and the code that
receives the server's data passes it in, so `npm run typecheck` checks that both still match.

## Still in `src/lib/player`

The rest of the player is still in `src/lib/player/` and moves in the next steps of T-08.
`subtitle-search.ts` (the phone's online subtitle search) asks two outside services, so it isn't a
pure rule. `next-episode-availability.ts` stays there with its relative import of the episode
tags feature's `contracts/` (node can't load another feature's root).
