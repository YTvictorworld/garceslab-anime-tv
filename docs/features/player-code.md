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
| `resume-position.ts` | where an episode resumes and its card's progress bar, from the episode's own saved position or the watch history ([episode resume](episode-resume.md); the player's own copies of the server's types) |
| `scrub.ts` | seeking with the remote (hold to scrub, commit) |
| `skip-button.ts` | when the TV's floating Skip intro / Skip outro button shows (the whole opening or ending, Up next first, never with Auto skip or over a panel) and how high it sits above the subtitles; the phone's button keeps its first 15 seconds |
| `hidden-controls-keys.ts` | what a remote key does while the TV controls are hidden (seek, show the controls, play/pause, or skip with the floating button) |
| `stream-telemetry.ts` | the torrent stats line of the controls |
| `subtitle-defaults.ts` | the default subtitle languages and the old-default migration |
| `track-matching.ts` | which audio and subtitle tracks the player picks |
| `up-next.ts`, `up-next-countdown.ts` | when the Up next card shows, and its countdown |

The server's generated types stay out of `domain/`: where a rule needs one, it declares its own
copy with the fields it reads (`WatchHistory`, `EpisodeProgress`, `TorrentStatus`, `TVPlayerPrefs`), and the code that
receives the server's data passes it in, so `npm run typecheck` checks that both still match.

### `application/`: opening the player, and the port

| File | What it does |
|---|---|
| `playback-session.ts` | opens the player on the stream it kept (`useOpenKeptStream`) and clears the session when the player route closes (`useCleanupPlaybackSession`) |
| `use-continuity-sync.ts` | `useContinuitySync`: while an episode plays, saves where it is (every 15 s, on pause, when the app goes to the background and on leaving), opens and ends the server's viewer session, and marks the episode watched when the rules of `domain/mark-watched.ts` say so (or when the user chose it with the eye) |
| `use-completion-save-service.ts` | `useCompletionSaveService`, mounted once by the signed-in layout: sends the "watched" saves left from earlier |
| `player-preferences.ts` | the player's settings on this device (subtitle and audio languages, sizes, seek steps, external player...), kept in the device storage, with `usePlayerPreferences` |
| `use-episode-positions.ts` | `useEpisodePositions`, `useEpisodePositionsByMedia`: each episode's saved position for one anime or several (Continue watching), through the port; undefined on an older server |
| `use-player-events.ts` | `usePlayerEventListener`, mounted once by the signed-in layout: runs the port's server events |
| `ports.ts`, `ports-context.ts` | what the player needs from outside (`PlayerPorts`) and the feature's context that holds it |

The port's members are hooks (for example `useServerEvents`): the server wiring runs inside
React as before, and the implementation is a fixed object, so a component always calls the same
hooks.

### `presentation/`: what you see

The player screen and its parts. `app/(app)/(media)/player.tsx` is only the route: it imports
`PlayerScreen` from `@/features/player`.

| File | What it shows |
|---|---|
| `player-screen.tsx` | `PlayerScreen`, phone and TV: the video, resume, the remote keys, panels and dialogs, up next, the viewer session's end, the stream errors and retries |
| `hooks/use-mpv-player.ts` | the bridge to the video view (the native mpv player, or the webOS `<video>` with its playback plan) and the automatic audio and subtitle choice |
| `tv-player-controls.tsx` | the TV's control bar: seek bar and scrubbing, the top bar with the episode and its tag, the buttons (skip, next, audio and subtitles, the eye) |
| `tv-player-panel.tsx`, `tv-player-dialog.tsx` | the TV's side panels (audio, subtitles, episodes, sources) and dialogs |
| `tv-up-next-card.tsx`, `tv-mark-watched-card.tsx` | the Up next card and its airing note, and the "Mark as watched?" card |
| `tv-skip-button.tsx` | the floating Skip intro / Skip outro button over the video ([episode tags and up next](episode-tags.md#skip-intro-and-skip-outro)) |
| `tv-stream-telemetry.tsx`, `use-tv-scrub.ts`, `tv-player-exit.ts` | the torrent stats line, the scrubbing hook, the exit animation |
| `player-controls.tsx`, `player-overlays.tsx`, `player-panel.tsx`, `player-auto-next.tsx` | the phone's controls, overlays, panels and up next card |
| `external-player-picker-sheet.tsx` | the phone's external player picker (the Profile tab opens it too) |
| `hooks/` | the screen hooks: controls visibility, gestures and seeking, skip data, up next, the mark-watched prompt and the player's eye |
| `public.ts` | what code outside the feature uses (re-exported by `index.ts`): the phone's external player picker and the time format |

The screen reaches the server only through the port: the watch history it resumes from, the
server's messages (a viewer session that ended) and the viewer session it takes again.
The player's eye saves through the port (`saveEpisodeProgress`), with the same save as the anime
page's episode actions, which `src/composition/providers/player-provider.tsx` connects.

### `infrastructure/`: the server side

| File | What it does |
|---|---|
| `session.ts` | the server's playback and stream events over the WebSocket: stream loading steps, direct stream ready or failed, the torrent stats, opening the player (or an external player) |
| `completion-save.ts` | the queue of "watched" saves wired to the device storage, the server and the profile session, and the service that sends what is left |
| `episode-progress-api.ts`, `episode-progress-request.ts` | the per-episode positions from the server (one anime, or several in groups of 100), with an older server's 404 read as "none" |
| `player-api.ts` | the port's implementation (`playerApi`): the server's own hooks for the watch history, the list progress and the viewer session, this TV's client id, the app state, and the completion saves |

`src/composition/providers/player-provider.tsx` puts `playerApi` in the feature's context; the
app mounts it in `app/_layout.tsx`.

## The direct play feature

Direct play (webOS plays a debrid stream straight from its URL and reads the MKV's subtitles
itself) is its own feature, `src/features/direct-play/`, used through `@/features/direct-play`:

| Folder | What is there |
|---|---|
| `domain/` | `direct-play-policy.ts` (retries, failure causes, the viewer session's end), `direct-play-startup.ts` (start-up timings), `direct-play-diagnostics.ts` (what the diagnostics panel and the log summary say), `direct-play-readers.ts` (the header and subtitle readers: the startup reader and the paced reader behind the first-frame gate), `mkv/` (the MKV reader: header, Cues, subtitle blocks, attachments, Range reads; `mkv-types.ts` holds its own copies of the server's MKV metadata and the player's subtitle line), `direct-play-source.ts` (what the session reads of the episode it plays) |
| `application/` | `ports.ts`: what the player's webOS playback plan uses from direct play (`DirectPlayPorts`: the session hook and the error handler) and what direct play needs from the player (`DirectPlayDependencies`: its preferences when a session starts); `ports-context.ts`: the feature's context, read with `useDirectPlayPorts` (exported by `contracts/hooks.ts`) |
| `infrastructure/` | `direct-play-session.ts`: the session (reads the header, hands the player streamed subtitle tracks, reads the first lines before play, opens the paced reads at the first frame, records the diagnostics), the port's implementation (`createDirectPlayPorts`) |
| `presentation/` | `tv-direct-play-diagnostics.tsx`, the panel the Info key opens, exported by `public.ts` for the player |

It doesn't import the player, so the player screen can import it without a cycle: the player's
preferences reach the session through `DirectPlayDependencies`, which
`src/composition/providers/direct-play-provider.tsx` fills with `getPlayerPreferences` (mounted
in `app/_layout.tsx`, inside the player's provider). The playback plan (`src/lib/player/web-playback-plan.web.ts`)
calls `useDirectPlayPorts().useDirectPlaySession(...)` where it called the session's hook
before, and passes `directPlayErrorMessage` from the same object.

## The video player's contract (`src/platform/player`)

The video view and its module (`MpvPlayerView`, `MpvPlayerModule`) and their types come from
`@/platform/player` (refactor step T-08 g), the only code that imports the native module
`expo-mpv-player`: libmpv on phones and Android TV / tvOS, the HTML5 `<video>` player on webOS
and Tizen (Metro still picks the module's `.web.ts` files). ESLint's `layers/native-modules`
rule fails on a direct import anywhere else in `app/` and `src/`. `application/player-preferences.ts`
keeps its own copy of the video output type (`VideoOutput`), since `application/` doesn't import
the platform. One file still reaches into the module by relative path:
`src/lib/player/direct-stream-format.ts` uses `streamedLineKey` from
`modules/expo-mpv-player/src/web/subtitles.ts`, because `node --test` loads it directly and can't
resolve `@/` paths; it switches when direct play's stream moves (below).

## Imports from outside into the feature

Code outside the feature imports `@/features/player`. A few files in `src/lib/` that the player
screen itself uses import the feature's `contracts/index.ts` (the rules) or `contracts/hooks.ts`
(the hooks and preferences) by relative path instead, because importing the root, which also
exports the screen, would close an import cycle (madge, and the webOS build, which picks the
`.web.ts` files madge can't see): `src/lib/player/index.ts`, `kept-direct-stream.ts`,
`playback-coordinator.ts`, `web-playback-plan.web.ts`,
and `src/lib/use-app-time-zone.ts`. (The stream start's controller no longer needs it: it opens the
kept stream through its port, which the composition fills with the player's hook.) The same exception the
refactor plan allows for `next-episode-availability.ts`; they switch to the root when they move
into a feature.

## Still in `src/lib/player`

The rest is still in `src/lib/player/`, and moves in the next steps:

- **The rest of direct play, the server's direct stream and the webOS playback plan.** T-08 (f)'s
  last part moved the MKV reader, the readers (`domain/`) and the session (`infrastructure/`, behind
  a port both ways, above). Checked file by file, these stay, because each would need a behaviour
  change, a cast, a new ESLint exception or an import cycle to move now:
  - `direct-play-first-subtitles.ts` (the first lines read before play): it asks the player's
    subtitle choice (`chooseSubtitleTrack`) which track will show. `direct-play`'s `domain/` can't
    import the player (its root exports the screen, which imports direct play: a cycle; and
    `node --test`, which loads this file, can't load another feature's root), and passing the
    choice in would change the calls its tests make (tests may only change their import paths);
  - `direct-play-starts.ts` and `direct-play-mode.ts` (the last debrid start kept for a direct-play
    retry, the build flags and the relay switch): the start record keeps the server's own episode
    and release, which the retry hands back to the stream start's server call. Own types would have
    to copy the whole episode and release (the stream start already keeps such copies, but one
    feature's `domain/` can't use another's). `direct-play-mode.ts` also reads React Native's
    `Platform`. They are used by the stream start, the player's server events and the player screen;
  - `direct-stream.ts`, `direct-stream-session.ts`, `direct-stream-format.ts` (the server's direct
    stream: the player events and streamed subtitles over the WebSocket): its module functions call
    the server (`buildSeaQuery`, the WebSocket hub), so it belongs in `infrastructure/`, but the
    player's server events (`features/player/infrastructure/session.ts`) and the stream start's
    controller use it, and a feature's `infrastructure/` can't be reached from outside (only the
    root, which re-exports `contracts/`). `direct-stream-format.ts`, loaded by `node --test`, uses
    the player module's `streamedLineKey` by relative path: inside a feature that path breaks the
    `relative-escape` rule and `domain/` can't import `@/platform/player`, so it would need its own
    copy of the subtitle de-duplication key, which must stay identical to the web player's;
  - `kept-direct-stream.ts` (the stream the player left running): it keeps the player's whole
    playback source, because the player opens it again from it, and six files outside direct play
    use it (two routes, the anime page's section, the profiles provider, the stream start's port,
    the player screen);
  - `web-playback-plan.web.ts` / `.ts` (what the webOS player plays): it is not only direct play.
    It also plans library files (the server's media info and transcode) and online streams (the
    server's proxy), calls the server inside its React hook and module functions (`buildSeaQuery`,
    the server URL and auth, the watch history hook) and reads the player's resume rules and
    episode positions. It now reaches the direct-play session through direct play's port; moving the
    plan itself needs its own port for those server calls and a decision on where it belongs (the
    player, or a playback-plan feature), so its first-frame and transcode paths change in one step
    with a TV test.
  This is the code that decides when the first frame and the first subtitles appear on webOS
  (start-up timings, paced reads, the first-subtitles window), which only a TV can check.
- **Where a source comes from** (`local-file-source.ts`, `server-local-source.ts`,
  `source-resolver.ts`, `playback-coordinator.ts`, `online-proxy`'s callers), `external-players.ts`,
  `player-prefs-remote.ts` and `types.ts` (the playback source type, built from the server's
  generated types: it needs translating into the feature's own types before it can move).
- **The session state** (`session-state.ts`: what plays, whether the player is open, how a
  stream start is going): the player's events write it, and the player, the stream start and
  the Profile tab read it. It is built from the server's generated types and most of it belongs
  to the stream start (T-09).
- **The phone's online subtitle search** (`subtitle-search.ts`) asks two outside services, so it
  isn't a pure rule; it needs a port.
- **Which episode comes next** (`next-episode-availability.ts`) stays with its relative import of
  the episode tags feature's `contracts/` (node can't load another feature's root).
