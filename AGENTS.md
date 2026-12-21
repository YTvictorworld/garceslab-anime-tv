# Garceslab Anime TV: guide for coding agents

Garceslab Anime TV is the LG webOS app of Garceslab Anime, a self-hosted fork of Seanime. It is
derived from **Seanime Tenji** (© AlkindiX and contributors, based on Seanime Tenji by 5rahim,
GPL-3.0): the code is not our property, so keep every copyright and license notice and log
meaningful changes as one file in `modifications/<topic>/` (template and rules in
`modifications/README.md`; `MODIFICATIONS.md` keeps the notices and a generated index, refreshed
with `npm run modifications:index`). Its server is `garceslab-anime-server` (local profiles,
viewer sessions, episode tags, title index). Human guide: [CONTRIBUTING.md](CONTRIBUTING.md);
feature docs: [docs/README.md](docs/README.md).

Seanime Tenji is the mobile and TV client for a [Seanime](https://github.com/5rahim/seanime)
server (a self-hosted anime/manga media server). One Expo / React Native codebase builds:

| Target | How | Player |
| --- | --- | --- |
| Android, iOS (phone) | Expo native builds | libmpv (`modules/expo-mpv-player`) |
| Android TV, tvOS | react-native-tvos (`EXPO_TV=1`) | libmpv |
| **LG webOS TV** | the TV UI as a web app via react-native-web (`SEANIME_WEBOS=1`), packaged as an `.ipk` | HTML5 `<video>` (`MpvPlayerView.web.tsx`) |
| **Samsung Tizen TV** (2021+) | the same web app, lowered for Chromium 76 and packaged as a `.wgt` by `tizen/build.mjs` | HTML5 `<video>` |

Only **webOS** is built by CI and tested on a TV; the other targets' code is kept but not built
(the platforms table in [README.md](README.md#platforms)). Most recent work is on **webOS**;
`webos/README.md` is its user-facing reference and
lists what is not yet verified on a real TV. `tizen/README.md` covers Samsung (untested on a TV).

## Where things are

```
app/                      expo-router routes; each screen branches on Platform.isTV
  (app)/(media)/player.tsx  the player route: it only imports PlayerScreen from @/features/player
  (out)/set-server-url.tsx  server URL + password setup
src/api/
  generated/              endpoints.ts + types.ts, generated from the Seanime server. DO NOT EDIT
  hooks/*.hooks.ts        react-query hooks per server area (useServerQuery / useServerMutation)
  client/requests.ts      buildSeaQuery: fetch, auth headers, error shape (SeaError)
  client/server-auth.ts   password hash header, HMAC ?token= for URLs (signed per path)
  components/             WebSocket provider + hub (publish/subscribe, sendWsMessage), server wrapper
src/components/
  tv/                     every TV screen and widget (tv-*.tsx); sizes via tvSize()/TV in tv-scale.ts
  features/               phone screens' building blocks (anime, media, discover, profile, ...)
src/features/
  player/                 the player (docs/features/player-code.md): domain/ (rules: tracks, resume,
                          mark watched, up next, scrub), application/ (open the player, progress,
                          preferences, the port), infrastructure/ (session.ts: WS events -> source,
                          server hooks, completion saves), presentation/ (player-screen.tsx: the
                          screen, TV remote keys; TV controls and panels; hooks/use-mpv-player.ts:
                          the view bridge)
  direct-play/            direct play: domain/ (retry, start-up and diagnostics rules, readers, mkv/:
                          the MKV reader), application/ports.ts (both ways with the player),
                          infrastructure/direct-play-session.ts (the session), the diagnostics panel
  stream-start/           the stream start (docs/features/stream-start-code.md): domain/ (current start
                          and late answers, step names, file chooser messages, release rules, own
                          types), application/ports.ts (the server), infrastructure/, presentation/
                          (the controller, the TV picker drawer, the phone sheet, the Continue
                          watching starter, the player's next-episode stream)
  home/                   the TV's home screen (Anime tab): presentation/ (tv-library-screen.tsx),
                          domain/ (trending rules, own types), application/ports.ts + infrastructure/
                          (watch history, library and Continue watching, trending)
  discover/               the TV's Discover tab (docs/features/home-and-schedule.md): presentation/
                          (tv-discover-screen.tsx), domain/ (seasons, own anime type), application/
                          ports.ts + infrastructure/ (the server's AniList lists)
  schedule/               the TV's Schedule tab: presentation/ (tv-schedule-screen.tsx), domain/
                          (schedule-days.ts: weeks, days, the older server's fallback), application/
                          ports.ts + infrastructure/ (the schedule and the collection)
  my-lists/               "is it in my list?" (mediaId -> status, contracts/) and the TV's My Lists
                          screen: presentation/ (tv-my-lists-screen.tsx), domain/ (list status, own
                          list types), application/ports.ts + infrastructure/ (the collection, tags,
                          favourites)
  anime-entry/            the anime page (docs/features/seasons.md): presentation/ (tv-anime-entry-
                          screen.tsx: tabs, Details, "open another season"; the Torrents tab), domain/ (own types),
                          application/ports.ts + infrastructure/ (watch history, AniList details)
  settings/               the TV's Settings tab (General, time zone, Updates, Server, diagnostics):
                          presentation/ (tv-settings-screen.tsx, tv-time-zone-screen.tsx),
                          application/ports.ts + infrastructure/ (live connection state, server test)
src/composition/
  providers/              plugs each feature's infrastructure/ into its port (one provider per feature)
  tabs/                   the tab structure (tab-layout.tsx; the (tabs) route only imports it), T-13 b
src/parked/               switched-off features (T-11): each <name>/ has contracts/ (the interface a
                          future implementation meets) and a README.md (what it did, TODO, old code)
src/platform/
  player/                 the video player's contract: the only import of expo-mpv-player (T-08 g)
src/lib/
  player/                 the player's parts still to move: web-playback-plan.web.ts (webOS: direct
                          play vs transcode, subs, fonts), session-state.ts,
                          direct-stream.ts + direct-stream-format.ts (webOS torrent/debrid via the
                          server's direct stream, "nativeplayer": streamed MKV subtitles, ASS packets
                          and PGS images, VideoCore client events)
  webos/                  the webOS platform layer (see below); luna-websocket.ts relays the
                          WebSocket through the app's JS service (webos/service/)
  debug-log-receiver.ts   streams logs to `npm run debug:logs` (tools/debug-log-receiver.mjs)
  offline/                what is left of offline mode (the TV uses it): connection state, Switch to
                          offline mode, queued list changes, the server's local catalog (src/parked/offline)
src/atoms/                jotai atoms (server URL/token in MMKV via atoms/storage.ts)
modules/expo-mpv-player/  player module: native mpv + web/ (web-video-player.ts, subtitles.ts,
                          libass.ts = JASSUB/libass for ASS; streamed tracks feed it)
webos/                    web-app.mjs (shared: export -> lower JS/CSS for Chromium 79 -> polyfills ->
                          JASSUB), build.mjs (web app -> JS service -> .ipk), jassub.mjs,
                          service-build.mjs, service/ (WebSocket relay for Node 8), appinfo.json, README.md
tizen/                    build.mjs (web app -> config.xml -> unsigned .wgt, signed with
                          TIZEN_SECURITY_PROFILE), config.xml, README.md
tests/*.test.ts           node:test unit tests (pure modules only)
```

### Find it fast

| Task | Start here |
| --- | --- |
| A TV screen's layout or focus | `src/features/<feature>/presentation/` (home, Discover, Schedule...) or `src/components/tv/tv-<screen>.tsx`, focus visuals in `tv-focus.tsx` |
| D-pad focus, scrolling to the focused card | `src/lib/webos/spatial-navigation.ts`, `scroll-animator.ts` |
| Remote keys, Magic Remote pointer, wheel, drag, Back | `src/lib/webos/remote.ts`, `remote-input.ts` |
| Player keys/shortcuts on TV | `useTVEventHandler` + `handleRemoteShortcut` in `src/features/player/presentation/player-screen.tsx` |
| What the webOS player plays (codecs, transcode, subs) | `src/lib/player/web-playback-plan.web.ts`, `src/lib/webos/playback-capabilities.ts` |
| Direct play: first frame, first subtitles, MKV reads | `src/features/direct-play/infrastructure/direct-play-session.ts`, `domain/direct-play-readers.ts`, `domain/mkv/` |
| Torrent/debrid stream start | `src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts` (the server through its port, `streamPlaybackType()`) |
| Stream WS events -> player source | `usePlayerEventListener` in `src/features/player/infrastructure/session.ts` |
| Subtitle rendering on webOS | `modules/expo-mpv-player/src/web/` (`web-video-player.ts`, `subtitles.ts`, `libass.ts`) |
| Server endpoint or type | `grep -n "<Name>" src/api/generated/endpoints.ts src/api/generated/types.ts` |
| Server-side behaviour | the Seanime repo at the matching tag, e.g. `gh api repos/5rahim/seanime/contents/<path>?ref=v3.10.4` |

## The webOS layer (`src/lib/webos`)

- `metro.config.js` (when `SEANIME_WEBOS=1`) resolves `react-native` to
  `react-native-tv.tsx`: react-native-web plus react-native-tvos APIs (TVFocusGuideView,
  useTVEventHandler, hasTVPreferredFocus) and overrides (`overrides/*`: Platform.isTV = true,
  BackHandler, Modal, Pressable...). Native-only packages map to `stubs/`.
- Focus is ours: `spatial-navigation.ts` picks the next element geometrically (Android
  FocusFinder rules) and honours guide options (trapFocus*, autoFocus, destinations).
- The packaged app runs from `file://`: requests send `Origin: null` (the server needs a
  password), `fetch()` of local files fails (use XHR, see `web/libass.ts`), workers
  load from blob URLs, and `install.ts` keeps the document URL fixed while routing.
- Target browsers: webOS 6 = Chromium 79 (build target), webOS 22 = 87, webOS 23 (LG C3) = 94.
  Samsung: Tizen 6.0 (2021) = Chromium 76 (the Tizen build's target, `chrome` in
  `buildWebApp`), 6.5 (2022) = 85, 7.0 = 94. Don't rely on CSS `min()`/`max()`/`clamp()`
  (Chromium 79), which can't be lowered.
  `webos/build.mjs` lowers JS/CSS and adds core-js polyfills; `css-compat.ts` covers CSS gaps.
- `Platform.OS === "web"` means webOS **or Samsung Tizen** in this repo; `Platform.isTV` is
  true there too. Tell them apart at runtime with `tizen-platform.ts` (`window.tizen`:
  `isTizenDevice()`, `currentTVPlatform()`, `tvBrand()` for "LG"/"Samsung" in messages).
  webOS-only objects (`PalmSystem`, Luna) are already guarded and do nothing on Tizen.
- Tizen keys: Back is 10009, play/pause 10252, CH+/- 427/428; media, colour and number keys
  arrive only after `registerTizenKeys()` (called once from `use-webos-runtime.web.ts`).
  Tizen has no relay service; the app tries without a password and reports a refusal
  (`isWebsocketRefusedForOrigin`) only after its own WebSocket handshake failed.

## Commands

```bash
npm install                 # see "Install" gotcha below
npm test                    # node:test, tests/*.test.ts (~60 tests, a few seconds)
npm run typecheck           # tsc --noEmit -p . (no errors allowed; CI runs it)
npm run cycles:check        # madge: no import cycles between source files (CI runs it)
npm run build:webos         # -> dist/webos/app/ and dist/webos/app.seanime.tenji_<v>_all.ipk (~2-3 min)
npm run serve:webos         # serves dist/webos/app on :8090 for a desktop browser (routes + relative assets handled)
npm run build:tizen         # -> dist/tizen/app/ and dist/tizen/SeanimeTenji_<v>.wgt (unsigned; same export steps)
npm run serve:tizen         # serves dist/tizen/app on :8090
npm run dev:webos           # dev server on :8083 (TV UI in Chrome at 1920x1080; arrows/Enter/Esc = remote)
npm run lint                # ESLint, folder rules only (docs/architecture/folder-rules.md); CI runs it
npm run docs:index          # regenerates the tables of docs/README.md from the page headers
tools/tv-perf.sh --device tv  # the app's CPU/RAM on a real TV (maintainer only; docs/development/testing-on-tv.md)
```

In a browser, set the viewport to 1920x1080 and point the app at a server (the saved
URL is `localStorage["seanime-mobile\\sea-server-url"]`, JSON-encoded). `npm run lint` checks
only the folder rules, not style; match the surrounding style.

## Where code goes (the refactor)

The app is being reorganised into `src/features/<name>/` (one folder per feature, with
`domain/`, `application/`, `contracts/`, `infrastructure/`, `presentation/` and an `index.ts`),
`src/shared/` (generic UI and utils), `src/platform/` (webOS, Tizen, native) and
`src/composition/` (start-up). Read [docs/architecture/overview.md](docs/architecture/overview.md)
for the tour and [CONTRIBUTING.md](CONTRIBUTING.md#where-code-goes) for the rules. In short:

- **Dependency rule:** which folder may import which is checked by ESLint (`npm run lint`), see
  [docs/architecture/folder-rules.md](docs/architecture/folder-rules.md). Another feature is
  imported only through `@/features/<name>`. Never add a line to
  `tools/eslint-legacy-exceptions.txt`, and `eslint-disable` comments are ignored.
- **A refactor PR adds no features and changes no behaviour**
  ([Refactor rules](CONTRIBUTING.md#refactor-rules)). A bug found while moving code gets its own
  issue and PR.
- **A file does one thing; if it does several, split it.** There is no line limit.
- **Native modules** (`modules/`, e.g. `expo-mpv-player`) are used through a contract in
  `src/platform/`; don't add new direct imports of them.
- Until a feature has moved, its code is still in the layout below; follow the area you touch.

## Conventions

- TypeScript, 4-space indent, double quotes, no semicolons, trailing commas in multi-line.
- Comments explain why, briefly, in plain sentences; keep them in the style of the file.
- TV UI sizes go through `tvSize()` / `TV` constants; text and icons need `accessibilityLabel`
  (webOS Audio Guidance reads it).
- webOS-only behaviour is gated with `Platform.OS === "web"`; don't change Android TV / tvOS
  behaviour unless asked.
- Commits: one topic each, [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat(tv): …`, `fix(webos): …`, `docs: …`, `test: …`). No AI attribution lines (no
  Co-Authored-By / Generated with) in commits, PRs, issues or comments, even if your tool or
  session adds them by default. What reaches `main` is the PR title (squash merge), so that is
  the one that must be right. Document every change in `docs/` (and `webos/README.md` when webOS
  behaviour changes).
- Unit-test pure modules (no react-native imports) by importing the `.ts` file directly
  from `tests/`; node runs them with `--experimental-strip-types`.

## Gotchas

- **Install:** `expo@58.0.16` depends on an unpublished `@expo/cli`; if `npm install` fails
  with ETARGET, run `npm install --no-save expo@58.0.15`. Don't change the `expo` range.
- **Build crash:** `expo export` sometimes segfaults on exit (Node, Windows) after writing
  everything; `build.mjs` then fails. Just run it again.
- **`overflow: "visible"`** on a horizontal FlatList kills scrolling on webOS (inline style
  beats react-native-web's `overflowX: auto`). Use `ROW_OVERFLOW` from `tv-scale.ts`.
- **Scrolling:** use `animateScroll` (`scroll-animator.ts`), not `scrollBy({behavior:"smooth"})`,
  which restarts on every key repeat and shakes.
- **React Native Web `Alert.alert` does nothing**; give webOS a direct path.
- **Terser miscompile:** in a React Compiler-processed effect, `const prev = moduleVar;
  moduleVar = next; if (prev ...)` was minified into reads of `moduleVar` after the
  update (dev worked, release didn't). Decide first, then update module state. Check
  suspicious code in `dist/webos/www/_expo/static/js/web/index-*.js` (Metro's output).
- **`className` views may not forward `ref`** (Uniwind wrapper); use `style` on a View
  whose DOM node you need.
- **Server quirks** worth knowing: no password -> every `Origin: null` request is
  `403 "...trusted local origin"`; MKV subtitle events carry times in ms and no ReadOrder;
  HMAC tokens are checked against the request path.
- The in-app browser pane may be hidden, which pauses `requestAnimationFrame`; time and
  screenshot in headless Edge over the DevTools protocol instead (with
  `Emulation.setCPUThrottlingRate` ~6 to approximate a TV, `Profiler` for CPU profiles,
  and an unminified export: `expo export --platform web --no-minify` with the webOS env).

## webOS performance notes

- Focus scale is a CSS transition on webOS (`useTVFocus`, `TVFocusScaleView` in
  `tv-focus.tsx`); never animate per frame in JS there.
- Horizontal rows of fixed-size cards pass `getItemLayout` (`MEDIA_ROW_LAYOUT`,
  `EPISODE_ROW_LAYOUT` in `tv-scale.ts`) so FlatList doesn't measure every cell.
- Per-media atoms are rebuilt with `reuseEqualEntries` so a refetch only re-renders cards
  whose data changed; cards read narrow status atoms (`useMediaCardSettings`).
- Screen transitions (`tv-screen-transition.tsx`) and the nav fade (`tv-nav-scrim.tsx`)
  use the Web Animations API / static gradients: opacity and transform only.

## The workflow you must follow

1. **Issue first.** Every change has an issue; the PR description says `Closes #N`.

   If your change covers only part of an issue, don't write `Part of #N` (the PR ready check
   doesn't accept it, and `Closes #N` would close the whole issue too early). Use a
   **sub-issue**: create one under the parent issue for exactly your scope (GitHub → the parent
   issue → Sub-issues → Create sub-issue, or ask a maintainer), and write `Closes #<sub-issue>`
   in the PR. The parent issue closes when all its sub-issues are done.

2. **Tests in every PR, including regression tests.** A bug fix adds a test in `tests/` that
   fails before the fix and passes after it (run it both ways). A feature adds tests that lock
   its behaviour.
3. **Docs in every PR**, in `./docs`. A new doc goes in `docs/<topic>/<page>.md` and starts with
   `# <Title>` and `<!-- summary: <one line> -->`; then `npm run docs:index` regenerates the
   tables in `docs/README.md` (never edit them by hand). See
   [docs/README.md](docs/README.md#adding-or-moving-a-page).
4. **The "(WIP)" rule.** Open the PR as a **draft** with a title starting with `(WIP)`. Only when
   every item of `.github/pull_request_template.md` is ticked and CI is green may you remove
   `(WIP)` and mark it ready. The `PR ready (WIP rule)` workflow (`.github/workflows/pr-ready.yml`,
   logic in `.github/scripts/pr-ready.sh`, tests in `pr-ready_test.sh`) fails otherwise. Never
   tick a box you didn't verify; write "n/a" next to a box that doesn't apply.
5. **Self-review before every push.** Review your own diff against the base branch for bugs,
   then: (1) check that each suspected bug is real by reproducing it, best with a failing
   test, otherwise with a concrete command or run; (2) fix the real ones, each with its
   regression test; (3) dismiss the ones you couldn't reproduce and say so briefly in the PR;
   (4) don't push until the review is done and the checks pass, reading each command's real
   exit code, not a summary or cut-off output. Also check by hand: for each feature touched,
   its root (`index.ts`) re-exports only `contracts/`, screens and `presentation/public.ts`
   (no ESLint rule can tell a screen apart, see
   [folder rules](docs/architecture/folder-rules.md#the-rules)). The PR description's **"Self-review"** section
   says what you found, what you reproduced and fixed, and what you dismissed and why; then
   tick *Self-review done*. Details:
   [CONTRIBUTING.md](CONTRIBUTING.md#self-review-before-pushing).
6. **The PR title is a Conventional Commit** (`type(scope): description`, imperative, English,
   no `(WIP)` once ready). PRs are **squash-merged** only, so the title becomes the single
   commit on `main` (GitHub appends ` (#N)`) and the nightly's `changes.json` entry; the
   `PR ready` check validates it. Allowed types: `feat`, `fix`, `docs`, `test`, `ci`, `build`,
   `chore`, `refactor`, `perf`, `style`, `revert`, `deps`. Commits inside the PR can be WIP; to
   resolve conflicts, merge `main` into the branch (no rebase or force-push needed). Details:
   [CONTRIBUTING.md](CONTRIBUTING.md#merging-squash-only).
   **Write the description for the person using the app**: what they notice, in everyday
   words, understandable without reading the code or the issue. No function, file or module
   names and no internal jargon ("completion saves", "cluster header", "paced reads", "lane",
   "RTD3"). Internal PRs (`ci`, `test`, `build`, `refactor`, `docs`) use plain words too. Put
   the technical detail in the PR body. Bad → good:
   - `fix(player): retry failed episode completion saves until the server confirms them`
     → `fix(player): finished episodes are always marked as watched, even if saving fails the first time`
   - `perf(player): start direct play without waiting on paced header, subtitle and font reads`
     → `perf(player): episodes start playing faster`
   - `fix(autoselect): rank preferred subtitle languages and count only text tracks`
     → `fix(autoselect): prefer releases that really have subtitles in your language`

### Testing on a real TV

You have no LG TV, so for a PR that **changes UI behaviour** (layout, focus/remote navigation,
Back, player, playback, subtitles) always: add the **`needs-tv-test`** label, tick *"Not tested
on a real TV"* in the template ("n/a" on *"Tested on a real LG webOS TV"*), and mention
**@YTvictorworld** in the PR description (a real mention, without the backticks the template uses) asking for a TV test, with the steps to check (use
[docs/development/testing-on-tv.md](docs/development/testing-on-tv.md)). Screenshots don't replace it. The tester
comments the result and swaps the label for **`tv-tested`**. With `needs-tv-test` the PR may be
ready for review (no `(WIP)`), but the *PR ready* check fails, so it can't be merged; never
remove the label yourself. Details: [CONTRIBUTING.md](CONTRIBUTING.md#testing-on-a-real-tv).
PRs with `needs-tv-test` are tested on the TV in the **GA Test** app (`app.garceslab.anime.test`),
built by CI as an artifact (`ga-test-pr<N>-<sha7>`, workflow `ga-test.yml`); never install a PR
build over the main app (`app.seanime.tenji`). See
[docs/development/testing-on-tv.md](docs/development/testing-on-tv.md#the-ga-test-app).

### Checks to run before "ready"

```bash
npm test                    # unit tests, incl. your regression test
npm run typecheck           # no type errors
npm run cycles:check        # no import cycles
npm run build:webos         # the .ipk must build
bash .github/scripts/pr-ready_test.sh   # only if you changed the WIP rule
npm run lint                # the folder rules; never add a line to tools/eslint-legacy-exceptions.txt
npm run modifications:check   # if you added or changed a file in modifications/ (CI runs it too)
npm run docs:check          # the docs/README.md tables match the page headers (CI runs it)
npm run links:check         # relative Markdown links point to files that exist (CI runs it)
bash .github/scripts/release-check_test.sh   # only if you changed release.yml or release-check.sh
bash .github/scripts/ga-test-check_test.sh   # only if you changed ga-test.yml or ga-test-check.sh
```

### Before and after screenshots

Every UI change needs BEFORE and AFTER screenshots at **1920×1080** in the PR (and in
`docs/images/` when they document a feature).

1. **A throwaway local server**, never the maintainer's or any production server. Build the
   server repository's image and run it on loopback with a scratch data directory:
   ```bash
   docker run --rm -d --name ga-scratch -p 127.0.0.1:43299:43211 \
     -e SEANIME_SERVER_HOST=0.0.0.0 -e SEANIME_SERVER_PORT=43211 \
     -e SEANIME_PROFILES_ENFORCE=true garceslab-anime-server:dev
   ```
   Set a server password in its web settings, and create made-up profiles (Alex, Sam, Kids).
   Don't log in to real accounts (AniList, TorBox) on it.
2. **The app:** `npm run build:webos`, then `npm run serve:webos` (http://localhost:8090). For
   BEFORE, build the base branch in a separate worktree the same way.
3. **Capture** with headless Chromium at a 1920×1080 viewport (Playwright or the DevTools
   protocol): set `localStorage["seanime-mobile\\sea-server-url"]` to the JSON-encoded
   `"http://127.0.0.1:43299"`, reload, drive the screens with key presses (arrows, Enter,
   Escape = Back) and take the screenshot. A one-shot page works with
   `chromium --headless=new --window-size=1920,1080 --screenshot=after.png http://localhost:8090/`.
4. **Privacy check every image** (open it): no real names, IP addresses, server URLs, emails,
   tokens, time zones (the Schedule header shows one) or paths with user names. Strip metadata
   and compress: `magick in.png -strip -resize '1600x1600>' -quality 78 docs/images/name.webp`.
5. `docker rm -f ga-scratch` when done.

## Working with the user

- **Ask before anything touches the user's real server or TV**, even read-only browsing, and
  say what it will do. Never start playback/streams or change server data without an explicit
  yes. A throwaway local server (above) is fine for protocol checks.
- Never put real IP addresses, hostnames, tokens or emails in code, docs, commits or
  screenshots; use `192.0.2.x` (documentation range) or `<server>` in examples.
- Don't commit, push, open PRs or merge unless asked; the user tests builds on an LG C3 (webOS 23) first.
- Explain fixes in plain words; the user is not reading diffs.
