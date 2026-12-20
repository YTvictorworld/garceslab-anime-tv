# Architecture overview (the refactor's target)
<!-- summary: Where the TV app's code is going in the refactor (features, shared, platform, composition), the rules between them, and how unused features are parked -->

The refactor (#60) reorganises the TV app step by step. Nothing changes for people using the
app. This page is the short version of where the code is going; the folder rules that CI
checks are in [Folder rules (ESLint)](folder-rules.md).

Today most code still lives in `src/lib`, `src/components` and `app/`. The new folders
`src/features`, `src/shared`, `src/platform` and `src/composition` exist (step T-06), each with a
`README.md` that says what goes in it, and the refactor fills them one feature at a time. Until
a feature has moved, new code follows the current layout of the area it touches.

## Status

| Step | What moved | Where |
|---|---|---|
| T-06 | The empty folders and their `README.md` | `src/features`, `src/shared`, `src/platform`, `src/composition` |
| T-07 | Episode tags: the tag rules and Skip filler's plan (`domain/`), the public list (`contracts/`) and the pill (`presentation/`) | `src/features/episode-tags` ([episode-tags.md](../features/episode-tags.md#code-and-tests)) |
| T-07 | The request limiter (a few requests at a time) | `src/shared/utils/request-limit.ts` |
| T-07 | The folder rules for wiring a feature's data in (`src/composition/providers/`) | `tools/eslint-layers.mjs`, [folder rules](folder-rules.md) |
| T-07 | Episode tags' data: the port (`application/ports.ts`), its context and the data hooks (`application/`), the server implementation (`infrastructure/`), the pill that fetches its own tags (`presentation/public.ts`), and the first provider | `src/features/episode-tags`, `src/composition/providers/episode-tags-provider.tsx` |
| T-07 | Search: the two TV search screens (`presentation/`), their data hooks and port (`application/`), the server implementation (`infrastructure/`), the suggestion rules (`domain/`), and its provider, which also opens the anime page from a result | `src/features/search`, `src/composition/providers/search-provider.tsx` ([remote-and-navigation.md](../features/remote-and-navigation.md#code-and-tests)) |
| T-07 | Search, second part: one search screen for both buttons (#76), and the smallest `my-lists` feature it needs: "is this anime in my lists?" (`contracts/`, a data hook and port in `application/`, the server implementation in `infrastructure/`, and its provider) | `src/features/search`, `src/features/my-lists`, `src/composition/providers/my-lists-provider.tsx` |
| T-07 | TV updates: the update banner and See what's new (`presentation/`, the banner in `presentation/public.ts`), the data hooks and port (`application/`), the server requests (`infrastructure/`), the rules for the banner and the change list (`domain/`), and its provider | `src/features/tv-updates`, `src/composition/providers/tv-updates-provider.tsx` ([tv-updates.md](../features/tv-updates.md#code)) |
| T-07 | Profiles: "Who's watching?", the profile editor and the nav bar's switcher (`presentation/`, the switcher in `presentation/public.ts`), switching profile and the port (`application/`), the profile requests and queries (`infrastructure/`), the types, avatar URL and edit rules (`domain/`), and its provider, which also connects the player | `src/features/profiles`, `src/composition/providers/profiles-provider.tsx` ([profiles.md](../features/profiles.md#code-and-tests)) |
| T-07 | Seasons: the seasons row of the anime page (`presentation/`, exported by `presentation/public.ts`), its data hook and port (`application/`), the server request (`infrastructure/`), the grouping and order rules (`domain/`), and its provider | `src/features/seasons`, `src/composition/providers/seasons-provider.tsx` ([seasons.md](../features/seasons.md#code-and-tests)) |
| T-08 | The player: its rules (`domain/`), opening the player, saving progress, marking watched and its preferences (`application/`), its server events, server hooks and completion saves (`infrastructure/`), the screen, TV controls and panels (`presentation/`), and its provider; the route only imports the screen | `src/features/player`, `src/composition/providers/player-provider.tsx` ([player-code.md](../features/player-code.md)) |
| T-08 | Direct play: its retry, start-up and diagnostics rules, the readers and the MKV reader with its own types (`domain/`), the session (`infrastructure/`) behind a port both ways with the player (`application/`, `src/composition/providers/direct-play-provider.tsx`), and the diagnostics panel (`presentation/`); the direct stream, the kept stream, the first-subtitles plan and the webOS playback plan stay in `src/lib/player` (see the code map) | `src/features/direct-play` ([player-code.md](../features/player-code.md#the-direct-play-feature)) |
| T-08 | The video player's contract: the app uses the native player module only through `@/platform/player` (ESLint `layers/native-modules`) | `src/platform/player` ([player-code.md](../features/player-code.md#the-video-players-contract-srcplatformplayer)) |
| T-09 | The stream start's rules: which start is current and late answers, the step names, the file chooser's messages, the auto-select ranking and the picker's rules (`domain/`, with its own copies of the server types); the server error helpers they share move to `src/shared/utils/server-errors.ts`. Then the port to the server (`application/`, `infrastructure/`, own types that fit the server's both ways), the controller and the release check, the TV picker drawer, the phone's picker sheet, the Continue watching starter and the player's next-episode stream (`presentation/`); the anime page's section and list stay outside (import cycles, see the code map) | `src/features/stream-start` ([stream-start-code.md](../features/stream-start-code.md)) |
| T-10 | Home (the Anime tab): the TV screen (`presentation/`), the trending rules and own types for the anime, episodes, Continue watching and library lists (`domain/`), the port to the watch history, library and trending (`application/`), its implementation (`infrastructure/`) and its provider; the search button opens `@/features/search`'s screen through its route; the route only picks the TV or the phone screen | `src/features/home`, `src/composition/providers/home-provider.tsx` ([home-and-schedule.md](../features/home-and-schedule.md#code-and-tests)) |
| T-10 | Discover: the TV screen (`presentation/`), its seasons and own anime type (`domain/`), the port to the server's lists (`application/`), its implementation (`infrastructure/`) and its provider; the route only picks the TV or the phone screen | `src/features/discover`, `src/composition/providers/discover-provider.tsx` ([home-and-schedule.md](../features/home-and-schedule.md#code-and-tests)) |
| T-10 | Schedule: the TV screen (`presentation/`), the week and day rules with its own schedule item type (`domain/`, from `src/lib/tv/schedule-days.ts`), the port to the server's schedule and collection (`application/`), its implementation (`infrastructure/`) and its provider; the route only picks the TV or the phone screen | `src/features/schedule`, `src/composition/providers/schedule-provider.tsx` ([home-and-schedule.md](../features/home-and-schedule.md#code-and-tests)) |
| T-10 | My Lists: the TV screen (`presentation/`) next to "is this anime in my lists?" (the `mediaId → status` map in `contracts/`), own types for the lists, entries, tags and favourites (`domain/`), the screen's port to the collection, tags and favourites (`application/`), its implementation (`infrastructure/`) in the existing provider; the route only picks the TV or the phone screen | `src/features/my-lists`, `src/composition/providers/my-lists-provider.tsx` ([home-and-schedule.md](../features/home-and-schedule.md#code-and-tests)) |
| T-10 | The anime page: the TV page with its Details tab, "open another season" and the Torrents tab (the stream list and its episode list, from `src/components/features/torrentstream`) (`presentation/`), own types for the anime, episodes and AniList's details (`domain/`), the port to the watch history and the details (`application/`), its implementation (`infrastructure/`) and its provider; the route only renders the page loader, moved unchanged into `src/components/features/media/anime-entry-page.tsx` (offline copy and downloads, parked by T-11) | `src/features/anime-entry`, `src/composition/providers/anime-entry-provider.tsx` ([seasons.md](../features/seasons.md#code-and-tests)) |
| T-10 | Settings, with Settings → Updates and the time zone screen: the screens and the debug log receiver drawer (`presentation/`), the port to the live connection's state and the connection test with its own connection types (`application/`), its implementation (`infrastructure/`) and its provider; the routes only import screens | `src/features/settings`, `src/composition/providers/settings-provider.tsx` ([home-and-schedule.md](../features/home-and-schedule.md#code-and-tests)) |
| T-13 (a) | `tools/tv-perf.sh`: the TV app's memory and CPU, and the TV's free memory and swap, read from `/proc` at rest and during an action; no baseline measured yet (needs the TV) | `tools/tv-perf.sh`, `tests/tv-perf.test.ts` ([testing on a TV](../development/testing-on-tv.md#measuring-cpu-and-memory)) |
| T-13 (b) | The tab structure: the tabs and how they mount (first visit, then kept mounted) with a mount log for the TV test; freezing hidden tabs is left for a TV test | `src/composition/tabs` ([remote and navigation](../features/remote-and-navigation.md#tabs)) |
| T-13 (c) | Long lists and images: every TV row and grid checked (already virtualised, card images already lazy); the lazy card image moved to `src/shared/ui`; the column of rows left unvirtualised for the remote's focus | `src/shared/ui/tv-lazy-image.tsx` ([remote and navigation](../features/remote-and-navigation.md#long-lists-and-card-images)) |

Still outside the episode tags feature, on purpose:

- **Up next, the Skip filler and recaps setting and the chapter names** belong to the player
  (`src/features/player`, and `src/lib/player` for what is still there); they use the feature
  through its root. Pure files
  that `node --test` loads directly (`next-episode-availability.ts`) import its `contracts/`
  by relative path, since node can't resolve `@/` or load the root's React components.

## Where things go

```
app/                    Expo Router: thin routes that only import a screen
src/
  composition/          start-up: providers, React Query, the connection to the server
    providers/          plugs each feature into its infrastructure/ and src/platform/
    tabs/               the tab structure: how the tabs are mounted and frozen
  platform/             where the app runs: webOS, Tizen and native (Luna, remote keys,
                        spatial navigation, react-native overrides and stubs)
  shared/               generic UI (buttons, focus, TV sizes), utils, logger
  api/                  HTTP and WebSocket client; generated/ is never edited by hand
  features/<name>/      one folder per feature: player, profiles, search, settings...
    index.ts            the only way in from outside: re-exports contracts/, the screens
                        and presentation/public.ts
    contracts/          types and hooks other features may use
    domain/             plain TypeScript, no React or API: tracks, resume, chapters...
    application/        use cases, data hooks and the ports they need (ports.ts)
    infrastructure/     implements the ports with the API, WebSocket or storage
    presentation/       screens, TV controls, screen hooks; public.ts for other features
  parked/<name>/        switched-off features (see below)
modules/                native Expo modules (Kotlin/Swift); they stay where they are
```

- **A feature** is something the user does or sees (the player, profiles, search). Its code
  lives in one folder, so a change to it touches one place.
- **`shared/`** is code any feature can use that knows nothing about features.
- **`platform/`** is the environment the app runs in, not a feature. The native modules of
  `modules/` (for example the mpv player) are used through a contract here, so the app doesn't
  import them directly and another platform only needs a different adapter.
- **`composition/`** wires everything together at start-up. Its `providers/` plug each
  feature into the outside world, and its `tabs/` hold the tab structure.

## Import paths

Each folder is imported with its `@/` path: `@/features/<name>`, `@/shared/...`,
`@/platform/...` and `@/composition/...` (and `@/parked/...` once something is parked). They all
come from the one `@/*` → `./src/*` path of `tsconfig.json`, which every tool reads:

- TypeScript (`npm run typecheck`);
- Metro, when it builds the app and the webOS bundle (Expo reads `tsconfig.json`'s paths);
- madge (`npm run cycles:check`, through `.madgerc`).

So a new folder under `src/` needs no new path. `tests/folder-aliases.test.ts` locks that
TypeScript and madge resolve the four folders, and that each one has its `README.md`.

## The rules

- Dependencies point inwards: `domain/` knows nothing outside itself (no React, API or
  platform), `application/` builds on `domain/` and declares the ports it needs, and screens
  don't call the API directly (they go through `application/`).
- A feature uses another one only through its root, `@/features/<name>`.
- **How a feature gets its data:** `application/ports.ts` declares what it needs as plain
  functions; its data hooks (in `application/`, with React Query) read the implementation from
  the feature's own React context; `infrastructure/` implements the port with `@/api` and
  translates the server's types into `domain/` types; `src/composition/providers/` puts that
  implementation in the context, and is the only place that imports a feature's
  `infrastructure/`. In plain words: `infrastructure/` and `platform/` are the cables,
  `composition/providers/` is the electrical panel, and features only declare what they need.
- `shared/` and `platform/` never import a feature.
- Platform suffixes (`.web.ts`, `.native.ts`) stay; Metro picks the right file.

ESLint checks these rules on every pull request; the exact list is in
[Folder rules (ESLint)](folder-rules.md). How to write a refactor PR (no new features, one
thing per file, self-review) is in [CONTRIBUTING.md](../../CONTRIBUTING.md#refactor-rules).

## Parked features

Features this project doesn't use are **parked**: they leave the app, but can come back.

- A parked feature becomes a **switched-off skeleton** in `src/parked/<name>/`: its
  `contracts/` (the interface a future implementation has to meet) and a `README.md` with what
  it did, a TODO list to rebuild it in the new architecture, and links to the old code.
- **The old code is deleted.** Before the first parking PR, a git tag, `before-parking`, marks
  the last commit that still has it; each `README.md` links that tag and the exact old paths.
- Its Expo Router routes are removed, or show a "not available" screen.
- The server keeps its routes (they answer "parked"), so the generated API types don't change.

Parked in the TV app (refactor step T-11): **downloads**, **online streaming**, **manga** and
**Nakama**; **offline mode** only in part. Each one's state:

| Feature | State | Skeleton |
|---|---|---|
| Nakama (watch together) | Parked: its server hooks (no screen used them) deleted | [`src/parked/nakama`](../../src/parked/nakama/README.md) |
| Manga | Parked: the phone's Manga tab, manga page, reader and its routes, the manga module's hooks and the unread badge deleted; opening a manga title on the phone shows "not available". The phone still browses manga titles from AniList (lists, Discover, search). The TV never had manga | [`src/parked/manga`](../../src/parked/manga/README.md) |
| Online streaming | Parked: the Online tab (TV and phone), its controller, the manual match (sheet and TV drawer) and the server's online stream hooks deleted; the app behaves as with the server's online streaming setting off (Continue watching never picks it). The player keeps playing an online source (nothing starts one), since removing it touches the player's start-up code | [`src/parked/onlinestream`](../../src/parked/onlinestream/README.md) |
| Downloads (device) | Parked: the phone's episode and manga chapter downloads (store, queue, native downloads, settings, screens, modal, badges, the downloaded tab and shelf, the offline copies of downloaded pages, the player's downloaded-file branch) deleted. Kept: `isLocalServer` (moved to `src/lib/local-server.ts`) and download to the server (debrid or the server's torrent client). The TV never ran any of it | [`src/parked/downloads`](../../src/parked/downloads/README.md) |
| Offline mode | **Parked only in part**: the saved offline copies of anime pages (no screen used them any more) deleted. The rest stays in `src/lib/offline` because the webOS TV uses it: the connection state, *Switch to offline mode* on the connection screen, the offline banner, the queue of list changes made while disconnected, and the server's local catalog (the On the server row and On Server tab). The README says what finishing it needs | [`src/parked/offline`](../../src/parked/offline/README.md) |

The Android, iOS, Android TV, tvOS and Samsung Tizen code is **not** parked: it stays as it
is, but CI doesn't build it. See the [platforms table](../../README.md#platforms).
