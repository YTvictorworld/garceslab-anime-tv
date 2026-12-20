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

### `application/`: opening the player, and the port

| File | What it does |
|---|---|
| `playback-session.ts` | opens the player on a source or on the stream it kept (`useStartOnlineStreamPlayback`, `useOpenKeptStream`) and clears the session when the player route closes (`useCleanupPlaybackSession`) |
| `use-continuity-sync.ts` | `useContinuitySync`: while an episode plays, saves where it is (every 15 s, on pause, when the app goes to the background and on leaving), opens and ends the server's viewer session, and marks the episode watched when the rules of `domain/mark-watched.ts` say so (or when the user chose it with the eye) |
| `use-completion-save-service.ts` | `useCompletionSaveService`, mounted once by the signed-in layout: sends the "watched" saves left from earlier |
| `player-preferences.ts` | the player's settings on this device (subtitle and audio languages, sizes, seek steps, external player...), kept in the device storage, with `usePlayerPreferences` |
| `use-player-events.ts` | `usePlayerEventListener`, mounted once by the signed-in layout: runs the port's server events |
| `ports.ts`, `ports-context.ts` | what the player needs from outside (`PlayerPorts`) and the feature's context that holds it |

The port's members are hooks (for example `useServerEvents`): the server wiring runs inside
React as before, and the implementation is a fixed object, so a component always calls the same
hooks.

### `presentation/`: what you see

The TV controls and panels and the phone player's pieces, used by the player screen:

| File | What it shows |
|---|---|
| `tv-player-controls.tsx` | the TV's control bar: seek bar and scrubbing, the top bar with the episode and its tag, the buttons (skip, next, audio and subtitles, the eye) |
| `tv-player-panel.tsx`, `tv-player-dialog.tsx` | the TV's side panels (audio, subtitles, episodes, sources) and dialogs |
| `tv-up-next-card.tsx`, `tv-mark-watched-card.tsx` | the Up next card and its airing note, and the "Mark as watched?" card |
| `tv-stream-telemetry.tsx`, `use-tv-scrub.ts`, `tv-player-exit.ts` | the torrent stats line, the scrubbing hook, the exit animation |
| `player-controls.tsx`, `player-overlays.tsx`, `player-panel.tsx`, `player-auto-next.tsx` | the phone's controls, overlays, panels and up next card |
| `external-player-picker-sheet.tsx` | the phone's external player picker (the Profile tab opens it too) |
| `hooks/` | the screen hooks: controls visibility, gestures and seeking, skip data, up next, the mark-watched prompt and the player's eye |
| `public.ts` | what code outside the feature places (re-exported by `index.ts`) |

The player's eye saves through the port (`saveEpisodeProgress`), with the same save as the anime
page's episode actions, which `src/composition/providers/player-provider.tsx` connects.

### `infrastructure/`: the server side

| File | What it does |
|---|---|
| `session.ts` | the server's playback and stream events over the WebSocket: stream loading steps, direct stream ready or failed, the torrent stats, opening the player (or an external player) |
| `completion-save.ts` | the queue of "watched" saves wired to the device storage, the server and the profile session, and the service that sends what is left |
| `player-api.ts` | the port's implementation (`playerApi`): the server's own hooks for the watch history, the list progress and the viewer session, this TV's client id, the app state, and the completion saves |

`src/composition/providers/player-provider.tsx` puts `playerApi` in the feature's context; the
app mounts it in `app/_layout.tsx`.

## Still in `src/lib/player`

The rest of the player is still in `src/lib/player/` and moves in the next steps of T-08.
`session-state.ts` is the playback and stream session state (what plays, whether the player is
open, how a stream start is going): the player's events write it, and the player, the stream
start and the Profile tab read it. It stays outside the feature because it is built from the
server's generated types and most of it belongs to the stream start (refactor step T-09).
`subtitle-search.ts` (the phone's online subtitle search) asks two outside services, so it isn't a
pure rule. `next-episode-availability.ts` stays there with its relative import of the episode
tags feature's `contracts/` (node can't load another feature's root).
