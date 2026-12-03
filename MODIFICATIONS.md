# Modifications

Garceslab Anime TV is a modified version of Seanime Tenji (GPL-3.0), derived from
[AlkindiX/seanime-tv](https://github.com/AlkindiX/seanime-tv) at version 0.4.0 (commit
`0df9c6d`). This file is the prominent notice of modifications required by section 5a of the
GPL-3.0. Every change is also in the git history. Some files of the MPL-2.0 module
`modules/expo-mpv-player` have been modified; they are listed below and stay under the MPL-2.0.

Maintained independently since 2026-11 by YTvictorworld.

## Modified MPL-2.0 files

Two native modules are under the MPL-2.0 ([LICENSES.md](LICENSES.md)).
`modules/expo-download-manager` is unchanged since the fork point (`0df9c6d`). In
`modules/expo-mpv-player` these files differ from it, all in the web (LG webOS) player:

| File | Dates | Changed by |
| --- | --- | --- |
| `modules/expo-mpv-player/src/MpvPlayer.types.ts` | 2026-11-24, 2026-11-27, 2026-12-01 | direct play, phase 1.5 (merge `ada3a05`, no PR); #35; #59 |
| `modules/expo-mpv-player/src/index.ts` | 2026-11-24, 2026-12-01 | direct play, phase 1.5; #59 |
| `modules/expo-mpv-player/src/web/libass.ts` | 2026-11-24 | direct play, phase 1.5 |
| `modules/expo-mpv-player/src/web/web-video-player.ts` | 2026-11-24, 2026-11-27, 2026-12-01 | direct play, phase 1.5; #35; #59 |
| `modules/expo-mpv-player/src/web/start-hold.ts` (new) | 2026-12-01 | #59 |

- **Phase 1.5 (2026-11-24):** fonts read from the file on the TV reach libass while playing
  (`MpvFontData`, `LibassRenderer.addFonts`), and the player's "no metadata" warning no longer
  logs the stream URL (debrid links carry the account's token).
- **#35 (2026-11-27):** the MKV's forced flag on subtitle tracks (`forced`).
- **#59 (2026-12-01):** `startHold`, which holds the start of playback until the first subtitle
  lines are ready (new `start-hold.ts`).

These files stay under the MPL-2.0, and their source is available in this repository. Their
notices are intact: no copyright or license line was removed or changed. `src/index.ts` keeps
its MPL-2.0 header; the other files had no header of their own in Seanime Tenji either, and they
and the new `start-hold.ts` are covered by the module's [LICENSE](modules/expo-mpv-player/LICENSE)
file (MPL-2.0, Exhibit A allows the notice in a LICENSE file of the directory). When you change
a file of an MPL-2.0 module, add it to this table. To check the list:
`git diff --stat 0df9c6d HEAD -- modules/expo-mpv-player modules/expo-download-manager`.

## 2026-11 (base, phase 0)

All for the LG webOS build:

- **Focus engine:** screens marked `inert` by Expo Router count as hidden, so the D-pad no
  longer lands on a control of a hidden tab; the Magic Remote wheel scrolls the page before
  a sideways row (`src/lib/webos/spatial-navigation.ts`, `src/lib/webos/remote.ts`).
- **Continue watching:** the start screen's cards and the hero's Play/Resume play the episode
  directly (debrid/torrent streams start on the card, with status and Back to cancel);
  "Upcoming" cards for airing shows that are caught up, with an optional build-time time zone
  (`EXPO_PUBLIC_TV_TIME_ZONE`) (`src/components/tv/*`, `src/lib/player/session.ts`, torrent
  stream controller).
- **Resume rule:** on the web TV builds an episode resumes, and its card shows progress, from
  10 seconds in up to 90 % (`src/lib/player/resume-position.ts` and its callers).
- Tests for the above in `tests/`, and notes in `webos/README.md`.
- **Branding:** a placeholder Garceslab Anime logo and splash (`branding/*.svg`, exported by
  `branding/export.sh`) replace Seanime Tenji's webOS icons and splash and the logo inside the
  app; the webOS title, vendor and description, and the Expo app name, say "Garceslab Anime".
  The webOS app id stays `app.seanime.tenji` for now.
- **OTA updates off** (`app.config.ts`): native builds no longer fetch Seanime Tenji's
  over-the-air updates, which would replace this app's code. The webOS build never used them.
- **Project files:** this file, `NOTICE`, a new `README.md`, issue templates, GitHub Actions
  workflows that build the webOS `.ipk` on every change (`webos.yml`) and attach it to a
  GitHub Release on version tags (`release.yml`), Dependabot, and the tracked
  `package-lock.json`.

## 2026-11 (episode tags)

- **Canon / filler / recap tags on TV episode cards** (`src/lib/episode-tags/episode-tags.ts`,
  `src/api/hooks/episode-tags.hooks.ts`, `src/components/tv/tv-episode-card.tsx`, and the
  anime page's library, Torrents and online stream lists): a CANON / FILLER / RECAP / MIX pill in
  the top-right corner of the art, from the server's `GET /api/v1/anime/episode-tags/{id}`
  (MyAnimeList data via Tenrai, jikan-edge and Jikan). Shown only when the server has data for
  the anime and at least one episode is filler or recap; otherwise, or on any error, cards are
  unchanged. While the server fetches, the app asks again every 4 s for about two minutes.
  Tests in `tests/episode-tags.test.ts`.
- **Episode tags beyond the anime page** (`src/components/tv/tv-episode-tag-pill.tsx`,
  `tv-continue-card.tsx`, `tv-hero-carousel.tsx`, `tv-player-controls.tsx`, `tv-player-dialog.tsx`,
  `app/(app)/(media)/player.tsx`): the pill on Continue watching cards, the hero's continue
  slide, the player's top bar, its Next button and the next-episode prompts. Requests go
  through `src/lib/episode-tags/request-limit.ts` (three at a time, one cache entry per anime).
- **Skip filler and recaps** (`src/lib/episode-tags/next-episode.ts`, a player setting synced
  per profile as `tv.skipFillerEpisodes`): next episode jumps over filler and recap episodes
  when tags are known. Tests in `tests/next-episode-tags.test.ts`.

## 2026-11 (profiles, phase 4: polish)

- **Player preferences per profile** (`src/lib/player/player-prefs-sync.ts`,
  `player-prefs-remote.ts`, a change listener in `player-preferences.ts`, started from
  `src/lib/profile/use-profile-switch.ts`): the synced preferences are loaded from and saved to
  the server's `GET/PATCH /api/v1/profiles/me/player-prefs` (`tv` section). Tests in
  `tests/player-prefs-sync.test.ts`.
- **Avatars:** the profile's avatar on the nav bar's Settings tab, and the avatar licence and
  CC BY credits under the "Create your profile" avatar grid.
- **Fan art removed:** `src/assets/images/luffy-01.png` is replaced by the app logo in the
  error illustration.
- **Branding:** user-facing texts say "Garceslab Anime" instead of "Seanime" (credits,
  identifiers, storage keys, the app id and upstream product names unchanged).
- **API types** regenerated from the server (`src/api/generated`).

## 2026-11 (documentation and contribution rules)

- **Docs:** a feature overview with screenshots in `README.md`; a new `docs/` folder as the home
  of all documentation (`docs/README.md` index, `profiles.md`, `home-and-schedule.md`,
  `episode-tags.md`, `direct-play.md`, `remote-and-navigation.md`, `building-webos.md`);
  `webos/README.md` stays the full webOS reference and points to it. Screenshots in
  `docs/images/` (WebP, made-up profiles).
- **Contribution rules:** `CONTRIBUTING.md` rewritten for this project (issue first, tests with
  regression tests and docs in every PR, the "(WIP)" rule), `AGENTS.md` extended (workflow,
  checks, before/after screenshots against a throwaway server), a pull request checklist, issue
  templates, and the `PR ready (WIP rule)` workflow (`.github/workflows/pr-ready.yml`,
  `.github/scripts/pr-ready.sh` with its tests). The existing workflows are unchanged.

## 2026-11 (versioning and releases)

- **Own version 1.0.0** (`package.json`, `package-lock.json`, `app.config.ts`): the project
  starts its own versioning at 1.0.0, released together with the server's version. The app id
  `app.seanime.tenji` is unchanged.
- **App update check** (`src/lib/app-release-updates.ts`, helpers moved to the new
  `src/lib/app-release.ts`): it looks at this repository's releases instead of Seanime Tenji's.
- **Release workflow** (`.github/workflows/release.yml`, `.github/scripts/release-check.sh` with
  its tests): it can also be run from `main` with a version and `confirm = publish` (it then
  checks the version, builds and creates the tag), with a read-only build job, and fails with a
  message on any mismatch. See `docs/releasing.md`.

## 2026-11 (release channels: nightly and stable)

- **Build identity** (`webos/build-identity.mjs`, `webos/build.mjs`, `src/lib/build-identity.ts`):
  the webOS build embeds its version, release channel (`stable`, `nightly` or `dev`, the default
  for local builds) and commit, and writes them to `build.json` in the app directory.
- **Settings** (`src/components/tv/tv-settings-screen.tsx`): on the TV builds the version line
  shows the channel and commit ("v1.0.0 · nightly (abc1234)"; a stable build shows "v1.0.0")
  instead of the OTA version.
- **App update check** (`src/lib/app-release-updates.ts`): on the TV builds only a stable build
  checks for a newer release; nightly and dev builds never show the notice.
- **Nightly workflow** (`.github/workflows/nightly.yml`, `.github/scripts/nightly-check.sh` and
  `nightly-release.mjs` with tests): every push to `main` republishes the `nightly` pre-release
  with the `.ipk`, `SHA256SUMS.txt`, `build.json` and `changes.json`. The stable release workflow
  builds with the `stable` channel. See `docs/releasing.md`.

## 2026-11 (TV updates: confirm before installing)

- **Update banner** (`src/components/tv/tv-update-banner.tsx`, `src/lib/tv-updates/tv-updates.ts`,
  `src/api/hooks/tv-updates.hooks.ts`): on webOS, when the Garceslab server reports a pending
  build from the self-hoster's updater, a compact banner at the top right under the navigation
  bar (rendered by `app/(app)/(tabs)/_layout.tsx`) offers it once per build with Install, See
  what's new and Later (never during playback); "See what's new"
  (`app/(app)/tv-update-changes.tsx`) lists the changes; installs go through a confirmation
  (`app/(app)/_layout.tsx`).
- **Settings** (`src/components/tv/tv-settings-screen.tsx`): an "Updates" section (installed
  and pending build, install, skip, last result, "updater unreachable"; only rows with data),
  only when the server has an updater configured; `SettingsRow` gets a lilac `accent`. See `docs/tv-updates.md`.

## 2026-11 (GA Test: TEST ENVIRONMENT tag)

- **TEST ENVIRONMENT tag** (`src/lib/test-environment.ts`, mounted from
  `src/lib/webos/install.ts`): the GA Test app (`app.garceslab.anime.test`) shows an amber tag
  at the top right of every screen, outside the React tree, above everything and ignoring
  focus and input. Decided at build time from the app id; the app-id handling of
  `webos/build.mjs` moved to `webos/app-id.mjs`, and `tizen/build.mjs` drops a stray
  `EXPO_PUBLIC_WEBOS_APP_ID`. Tests in `tests/test-environment.test.ts`; see
  `docs/testing-on-tv.md`.

## 2026-11 (subtitle track at start)

- **Subtitle and audio track choice** (`src/lib/player/track-matching.ts`, new; re-exported by
  `src/lib/player/player-preferences.ts`): languages are compared by canonical code (ISO 639-1
  from 639-2 codes, IETF tags and names, whole words only) instead of substrings, so `es` no
  longer matches "Portuguese" or "Japanese"; a regional tag (`es-419`) prefers that region;
  forced tracks (flag or name) are skipped like signs & songs, in the fallback too.
- **When it runs** (`src/lib/player/use-mpv-player.ts`): again when the profile's preferences
  change during playback (the profile sync may finish late) and after the source URL changes
  (direct play -> transcode), never after a track was picked by hand.
- **Forced flag** passed from the MKV to the web player (`modules/expo-mpv-player/src/MpvPlayer.types.ts`,
  `web/web-video-player.ts`, `src/lib/player/direct-play-session.ts`), and relayed play lists the
  server's tracks with their IETF tag (`streamedSubtitleTracks` in
  `src/lib/player/direct-stream-format.ts`).
- **Default subtitle languages** (`src/lib/player/subtitle-defaults.ts`, `player-preferences.ts`):
  `es-419, spa, es, spanish, eng, en, english` instead of Seanime Tenji's `eng, en, english`. A
  device or profile whose saved value is exactly the old default is moved to the new one once
  (`player-preferences.ts` for the device, `player-prefs-sync.ts` / `player-prefs-remote.ts` for
  profiles, written back through the profile sync). The subtitle search opens on the first
  preferred language's ISO 639-1 code (`player-panel.tsx`).
- Tests in `tests/track-matching.test.ts` and `tests/subtitle-defaults.test.ts`; doc in
  `docs/subtitles.md`.

## 2026-11 (audio track at start)

- **Audio track choice** (`src/lib/player/track-matching.ts`: `chooseAudioTrack`,
  `createAudioAutoSelect`; `src/lib/player/use-mpv-player.ts`): the preferred audio language is
  chosen whenever the audio tracks appear or change, when the profile's preferences arrive and
  once playback is ready, instead of once on the first track list (which in direct play had no
  audio track yet, so the file's default played). A track picked by hand is kept for the
  episode; tracks the TV plays silently are skipped; forced and signs & songs rules no longer
  apply to audio.
- Tests in `tests/audio-auto-select.test.ts`; doc in `docs/audio-tracks.md`.

## 2026-11 (Up next card and chapter names)

- **Next episode of an airing show** (`app/(app)/(media)/player.tsx`,
  `src/lib/player/next-episode-availability.ts`): Seanime Tenji found the next episode in the
  source's episode list or up to AniList's episode count. A torrent or debrid stream has no list
  and an airing show no count, so it never had a next episode: no Up next card and no *Next
  episode* button. The airing schedule (`nextAiringEpisode`) now says whether the next episode
  has aired, and one that hasn't is never offered, also from a list or with *Skip filler and
  recaps*, which doesn't fall back to an aired filler episode (downloaded files still play
  whatever the schedule says). The TV shows a non-focusable "Episode N airs ..." note instead
  of the card (`TVUpNextAiringNote` in `src/components/tv/tv-up-next-card.tsx`, the Schedule's
  time zone and format).
- **Up next timing** (`src/lib/player/up-next.ts`, `use-auto-next-episode.ts`): the ED, else a
  Preview chapter, else the last 90 seconds (was: the ED or the last 20 seconds); never during
  the opening. The hook's "may the card run" rule is a pure function.
- **Chapter names** (`src/lib/player/chapter-types.ts`, `use-skip-data.ts`): Seanime Tenji's two
  regular expressions (`opening`/`op`, `ending`/`ed`/`credits`) are replaced by a table of
  whole-word patterns (Intro, OP1, Outro, ED 2, Staff Credits, Preview, localised names) used by
  the skip buttons and the card; content chapters (Part A/B, Avant, Recap, Prologue, Epilogue)
  never count. A debug log says which source gave the skip times.
- Tests in `tests/up-next.test.ts`, `tests/up-next-one-piece.test.ts`,
  `tests/next-episode-availability.test.ts` and `tests/chapter-types.test.ts`; doc in
  `docs/episode-tags.md`.

## 2026-11 (direct play: lost subtitle lines)

- **Locating subtitle blocks from the Cues** (`src/lib/player/mkv/subtitle-extractor.ts`): when
  a read doesn't include a cluster's header, its length is no longer taken from the first byte
  pattern that looks like a block of the right track. A candidate must be a complete SimpleBlock
  or BlockGroup of the cue's track, a guess is kept only when it is the only one and is dropped
  when another block of the cluster doesn't match it, and an unclear case reads the cluster's
  header. A block that runs past the end of the file is given up on instead of being read again
  forever. Blocks given up on are counted (`dropped`) and shown in the direct-play summary
  (`src/lib/player/direct-play-diagnostics.ts`).
- Tests in `tests/mkv-subtitle-cluster-header.test.ts` and an optional local check,
  `tests/mkv-subtitles-local-file.test.ts`; doc in `docs/direct-play.md`.

## 2026-11 (direct play: subtitle reads when resuming mid-file)

- **Backward subtitle reads** (`src/lib/player/mkv/subtitle-extractor.ts`): after a resume or
  seek mid-file, the lines before the playhead are read in merged reads (`coalesceAround`: back
  from the latest unread line, same 2 MiB gap and 6 MiB read caps as the forward reads) instead
  of about one subtitle block per request. Order, pacing and pausing are unchanged: the
  playhead's lines first, background reads paced and stopped while the video buffers or seeks.
- Tests in `tests/mkv-subtitle-backfill.test.ts`; doc in `docs/direct-play.md`.

## 2026-11 (seasons row)

- **Seasons row on the anime page** (`src/components/tv/tv-anime-entry-screen.tsx`, new
  `tv-seasons-row.tsx`, `src/api/hooks/anime-franchise.hooks.ts`,
  `src/lib/anime-seasons/franchise.ts`, `src/atoms/anime-entry.atoms.ts`): the franchise's
  seasons (AniList PREQUEL/SEQUEL chain, walked lazily through the server's media details with
  depth and request caps), movies, OVAs and specials, with the profile's list status and
  progress. OK replaces the page with the chosen entry's, on the same tab, focused on it in the
  row; the tab bar no longer takes focus on such a page.
- Tests in `tests/anime-seasons.test.ts`; doc in `docs/seasons.md`.

## 2026-11 (episode progress: retried "watched" saves)

- **Completion save queue** (`src/lib/player/completion-save-queue.ts`, `completion-save.ts`,
  `src/lib/player/use-continuity-sync.ts`, mounted in `app/(app)/_layout.tsx`): the 85 %
  "watched" save counts as done only after the server confirms it. A failed save is retried
  with backoff, again when the player is left or the app goes to the background, and on the
  next start from a queue persisted per server and profile; one request at a time per episode.
- Tests in `tests/completion-save-queue.test.ts`; doc in `docs/episode-progress.md`.

## 2026-11 (direct play: faster start)

- **Header read** (`src/lib/player/mkv/mkv-demux.ts`): the first read is 256 KiB, the Cues are
  read (512 KiB) as soon as the SeekHead names them, in parallel with one 64 KiB read past the
  attachments, and every read is kept so no range is read twice (3 requests in 2 round trips
  instead of 7 sequential ones on a typical WEB-DL). `readMkvIndex` reports its steps.
- **Readers** (`src/lib/player/direct-play-readers.ts`, `direct-play-session.ts`): the header
  is read without the 1 s pacing; the subtitle and font reads (paced as before) wait for the
  first frame, and the fonts no longer wait a fixed 4 s.
- **Startup timings** (`src/lib/player/direct-play-startup.ts`, `direct-play-diagnostics.ts`,
  `session.ts`, `types.ts`): when the link arrived, each header step, the `<video>`'s
  loadstart/loadedmetadata/canplay/playing and first `timeupdate`, and the first subtitle
  lines and fonts, in Playback stats and one log line per start.
- Tests in `tests/direct-play-startup.test.ts` and `tests/direct-play-startup-timing.test.ts`;
  doc in `docs/direct-play.md` and `webos/README.md`.

## 2026-11 (episode progress: marking episodes watched)

- **Watched at the credits** (`src/lib/player/mark-watched.ts`, `use-continuity-sync.ts`): the
  automatic save happens when playback reaches the ending credits (ED from chapters or AniSkip,
  trusted only in the last 30 % of the runtime) or 85 %, whichever comes first;
  leaving earlier never marks the episode.
- **"Mark as watched" choices** (`src/lib/player/mark-watched.ts`,
  `src/components/features/player/hooks/use-mark-watched-prompt.ts`,
  `src/components/tv/tv-mark-watched-card.tsx`, a few lines in `app/(app)/(media)/player.tsx`,
  `markCompleted` in `use-continuity-sync.ts`): "Next episode" before the credits and 85 % offers "Mark
  as watched and continue" / "Continue without marking" (focused by default).
- **Watched eye in the player** (`src/components/features/player/hooks/use-player-watched-eye.ts`,
  a button and `checked` / `tint` props on `TVRoundControl` in `tv-player-controls.tsx`,
  `setUserWatchedChoice` / `cancelCompletion` in `use-continuity-sync.ts`, `cancel` in
  `completion-save-queue.ts`, `saveEpisodeProgress` resolving with the result): marks or unmarks
  the playing episode; the automatic save respects that choice.
- **Watched eye** (`src/components/tv/tv-watched-eye.tsx`, `tv-watched-eye-layout.ts`, used by
  the anime page and the torrent and online stream episode lists; a `trailingInset` prop on
  `tv-episode-card.tsx`): an eye at the end of each episode's title line shows and toggles
  watched / unwatched. `src/lib/webos/spatial-navigation.ts` gets "satellites"
  (`registerFocusSatellite`, `satellitePlan`): the eye is reached with Down from its card, Up
  returns, Left / Right move between eyes, and nothing else lands on it. `rankCandidates` is
  exported for the test (and the module imports its helpers with `.ts` extensions so node can
  load it).
- **Continue watching actions** (`src/components/tv/tv-episode-actions.tsx`, an `actions` prop
  on `tv-episode-card.tsx` set by `tv-continue-card.tsx`, mounted in `app/(app)/_layout.tsx`):
  hold OK or the yellow key to mark the episode watched without playing it.
- Tests in `tests/mark-watched.test.ts` and `tests/completion-save-queue.test.ts`; docs in
  `docs/episode-progress.md`, `docs/remote-and-navigation.md`, `docs/direct-play.md` and
  `webos/README.md`.

## 2026-12 (direct play: subtitles from the first frame)

- **First subtitle lines before play** (`src/lib/player/direct-play-first-subtitles.ts`,
  `direct-play-session.ts`): right after the header, while the `<video>` loads, the shown
  track's lines of the first 20 s from the start position (the beginning or the resume point)
  are read with the header's unpaced reader, in at most 8 small reads, plus the fonts when the
  set is 8 MiB or less. Only with subtitles on and a text track to show. A stream from Continue
  watching starts at the watch history's resume point (`directPlayStartSec`, passed from
  `web-playback-plan.web.ts`), so the lines are read there and the `<video>` starts there.
- **Subtitle extractor** (`src/lib/player/mkv/subtitle-extractor.ts`): `readWindow` reads the
  blocks of a time window with a given reader; the usual reads wait for it, so nothing is read
  twice.
- **Web player** (`modules/expo-mpv-player/src/web/start-hold.ts`, `web-video-player.ts`,
  `MpvPlayer.types.ts`; `src/lib/player/types.ts`, `use-mpv-player.ts`): a source's
  `startHold` holds play() until it is ready, at most 1.5 s after `canplay` (4 s when no
  `canplay` comes); the viewer's own play or pause ends the hold. `modules/expo-mpv-player` is under the
  MPL-2.0: the changed files and the new `start-hold.ts` stay MPL-2.0.
- **Startup timings** (`src/lib/player/direct-play-startup.ts`): Playback stats and the log line
  show `first subtitles ready X ms (waited Y ms / cap Z ms)`.
- Tests in `tests/direct-play-first-subtitles.test.ts` and
  `tests/direct-play-startup-timing.test.ts`; doc in `docs/direct-play.md` and `webos/README.md`.

## 2026-12 (time zone setting)

- **Settings → General → Time zone** (`src/components/tv/tv-settings-screen.tsx`, new
  `tv-time-zone-screen.tsx` and route `app/(app)/tv-time-zone.tsx`): *Automatic* (the TV's
  zone, shown with its offset) or a zone from a list (suggested zones, then by region).
- **One time zone for every time** (new `src/lib/time-zone.ts` and `use-app-time-zone.ts`):
  the profile's choice, then the build option `EXPO_PUBLIC_TV_TIME_ZONE`, then the TV's zone;
  unknown zones are skipped. It replaces the build-option constants in `tv-continue-card.tsx`,
  `tv-schedule-screen.tsx` and `app/(app)/(media)/player.tsx` (the Up next airing note).
- **Player preferences** (`src/lib/player/player-preferences.ts`, `player-prefs-sync.ts`,
  `src/api/generated/types.ts`): a synced `timeZone` preference, saved in a request of its own
  for older servers; the player screen's preference hook saves only the keys it changes, so its
  copy never undoes a change saved elsewhere.
- Tests in `tests/time-zone.test.ts` and `tests/player-prefs-sync.test.ts`; docs in
  `docs/home-and-schedule.md`, `docs/profiles.md`, `docs/episode-tags.md`,
  `docs/building-webos.md` and `webos/README.md`.

## GPL-3.0 compliance checklist

- [x] **Prominent modification notices with dates (§5a):** this file, `NOTICE`, the README's
      "Credits & License", and the git history (every change is a dated commit).
- [x] **License files untouched:** `LICENSE` (GPL-3.0) and `LICENSES.md` (MPL-2.0 modules) are
      unchanged, and so are the copyright and license notices in the sources. The modified
      MPL-2.0 files (see "Modified MPL-2.0 files" above) stay MPL-2.0 and their source stays
      available here.
- [x] **Same license, no additional restrictions.**
- [ ] **Source for every `.ipk` we distribute (§6):** releases are built only from a version
      tag by `.github/workflows/release.yml`, and each GitHub Release links that tag's source.
      Ticked when the first release is published.
