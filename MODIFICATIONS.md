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
| `modules/expo-mpv-player/src/MpvPlayer.types.ts` | 2026-11-24, 2026-11-27, 2026-12-01, 2026-12-28 | direct play, phase 1.5 (merge `ada3a05`, no PR); #35; #59; translated subtitles and converted streams |
| `modules/expo-mpv-player/src/index.ts` | 2026-11-24, 2026-12-01 | direct play, phase 1.5; #59 |
| `modules/expo-mpv-player/src/web/libass.ts` | 2026-11-24 | direct play, phase 1.5 |
| `modules/expo-mpv-player/src/web/web-video-player.ts` | 2026-11-24, 2026-11-27, 2026-12-01, 2026-12-28 | direct play, phase 1.5; #35; #59; translated subtitles and converted streams |
| `modules/expo-mpv-player/src/web/start-hold.ts` (new) | 2026-12-01 | #59 |
| `modules/expo-mpv-player/src/web/streamed-lines.ts` (new) | 2026-12-28 | translated subtitles |

- **Phase 1.5 (2026-11-24):** fonts read from the file on the TV reach libass while playing
  (`MpvFontData`, `LibassRenderer.addFonts`), and the player's "no metadata" warning no longer
  logs the stream URL (debrid links carry the account's token).
- **#35 (2026-11-27):** the MKV's forced flag on subtitle tracks (`forced`).
- **#59 (2026-12-01):** `startHold`, which holds the start of playback until the first subtitle
  lines are ready (new `start-hold.ts`).
- **Translated subtitles (2026-12-28):** a streamed subtitle line may carry an `id` that a later
  line replaces (new `streamed-lines.ts`), and subtitle tracks report their stream number
  (`streamNumber`), for the server's translated Spanish track; streamed subtitles may add tracks
  while playing (`subscribeTracks`), for the server's OCR tracks.

These files stay under the MPL-2.0, and their source is available in this repository. Their
notices are intact: no copyright or license line was removed or changed. `src/index.ts` keeps
its MPL-2.0 header; the other files had no header of their own in Seanime Tenji either, and they
and the new `start-hold.ts` and `streamed-lines.ts` are covered by the module's [LICENSE](modules/expo-mpv-player/LICENSE)
file (MPL-2.0, Exhibit A allows the notice in a LICENSE file of the directory). When you change
a file of an MPL-2.0 module, add it to this table. To check the list:
`git diff --stat 0df9c6d HEAD -- modules/expo-mpv-player modules/expo-download-manager`.

## Changes

Each change has its own file in [modifications/](modifications/README.md), in a folder per topic,
with its date and the files it touched. This index is generated from those files
(`npm run modifications:index`); don't edit it by hand. To add a change, see
[modifications/README.md](modifications/README.md).

<!-- BEGIN GENERATED INDEX -->

### base-and-branding

- 2026-12 · [Unused features are parked: Nakama, manga, online streaming, downloads, part of offline mode (#122)](modifications/base-and-branding/2026-12-parked-features.md)
- 2026-11 · [First webOS changes, Garceslab Anime branding and project files (phase 0)](modifications/base-and-branding/2026-11-base-phase-0.md)
- 2026-11 · [Lilac colours, logo and icons for Garceslab Anime](modifications/base-and-branding/2026-11-lilac-colour-identity.md)

### ci-and-releases

- 2026-12 · [Folder rules for wiring a feature's data into it (#96)](modifications/ci-and-releases/2026-12-folder-rules-feature-wiring.md)
- 2026-12 · [Folder rules of the refactor checked with ESLint (#78)](modifications/ci-and-releases/2026-12-folder-rules-eslint.md)
- 2026-12 · [Type and import-cycle checks on every pull request (#75)](modifications/ci-and-releases/2026-12-typecheck-and-import-cycles.md)
- 2026-11 · [Nightly and stable release channels (#16)](modifications/ci-and-releases/2026-11-release-channels-nightly-and-stable.md)
- 2026-11 · [Own version 1.0.0, update check and release workflow (#10)](modifications/ci-and-releases/2026-11-versioning-and-releases.md)

### docs-and-contributing

- 2026-12 · [The refactor's new code folders and their import paths (#91)](modifications/docs-and-contributing/2026-12-refactor-folder-skeleton.md)
- 2026-12 · [The refactor's rules, self-review before pushing, and the platforms table (#89)](modifications/docs-and-contributing/2026-12-refactor-rules-and-self-review.md)
- 2026-12 · [Docs grouped by topic, with a generated index and a link check (#87)](modifications/docs-and-contributing/2026-12-docs-by-topic.md)
- 2026-11 · [Documentation folder and contribution rules](modifications/docs-and-contributing/2026-11-documentation-and-contribution-rules.md)

### episode-progress

- 2026-12 · [Each episode resumes from its own position, also after opening another episode of the show (#122)](modifications/episode-progress/2026-12-per-episode-resume.md)
- 2026-12 · [Rewatching an earlier episode never moves the list progress back](modifications/episode-progress/2026-12-rewatch-keeps-progress.md)
- 2026-11 · [Marking episodes as watched (#51)](modifications/episode-progress/2026-11-marking-episodes-watched.md)
- 2026-11 · [Watched saves retried until the server confirms them (#48)](modifications/episode-progress/2026-11-retried-watched-saves.md)

### episode-tags

- 2026-12 · [Episode tags fetch their data from inside their feature (nothing changes for you) (#98)](modifications/episode-tags/2026-12-episode-tags-data-in-feature.md)
- 2026-12 · [Episode tags move into their own feature folder (nothing changes for you) (#93)](modifications/episode-tags/2026-12-episode-tags-feature-folder.md)
- 2026-11 · [Canon, filler and recap tags on episode cards](modifications/episode-tags/2026-11-episode-tags.md)

### home-and-navigation

- 2026-12 · [Continue watching puts the show you watched last first (#122)](modifications/home-and-navigation/2026-12-continue-watching-last-watched-first.md)
- 2026-12 · [Discover, Schedule and the home screen move into their feature folders (nothing changes for you) (#122)](modifications/home-and-navigation/2026-12-home-schedule-discover-feature-folders.md)
- 2026-12 · [My Lists, Settings and the anime page move into their feature folders (nothing changes for you) (#122)](modifications/home-and-navigation/2026-12-anime-page-my-lists-settings-feature-folders.md)
- 2026-12 · [The seasons row asks for each entry only once (#122)](modifications/home-and-navigation/2026-12-seasons-row-one-request-per-entry.md)
- 2026-12 · [The seasons row moves into its own feature folder (nothing changes for you) (#122)](modifications/home-and-navigation/2026-12-seasons-feature-folder.md)
- 2026-12 · [Time zone setting for the schedule and airing times (#62)](modifications/home-and-navigation/2026-12-time-zone-setting.md)
- 2026-12 · [The Anime tab's search finds any anime, and shows the status of the ones in your lists](modifications/home-and-navigation/2026-12-one-search-screen.md)
- 2026-12 · [The two TV search screens move into their own feature folder (nothing changes for you)](modifications/home-and-navigation/2026-12-search-feature-folder.md)
- 2026-11 · [Seasons row on the anime page (#49)](modifications/home-and-navigation/2026-11-seasons-row.md)
- 2026-11 · [Library search opens from a round button next to the nav bar](modifications/home-and-navigation/2026-11-library-search-button.md)
- 2026-11 · [Schedule tab on the TV: the web's release calendar as a week grid](modifications/home-and-navigation/2026-11-schedule-tab-and-calendar.md)
- 2026-11 · [Search as you type with the on-screen keyboard](modifications/home-and-navigation/2026-11-search-as-you-type.md)
- 2026-11 · [Title suggestions from the server while typing a search](modifications/home-and-navigation/2026-11-search-title-suggestions.md)
- 2026-11 · [Web-like look on the TV: anime page backdrop, card gradients and the Releasing badge](modifications/home-and-navigation/2026-11-web-like-look-and-releasing-badge.md)

### player

- 2026-12 · [A friendly card when the episode isn't found (#122)](modifications/player/2026-12-episode-not-found-card.md)
- 2026-12 · [A late answer of an old stream start no longer clears the new one (#122)](modifications/player/2026-12-stale-stream-start-answers.md)
- 2026-12 · [A Skip intro button over the video, ready to press with OK (#122)](modifications/player/2026-12-floating-skip-intro-button.md)
- 2026-12 · [Clear messages from the server's error codes, and no pointless retries (#122)](modifications/player/2026-12-structured-server-errors.md)
- 2026-12 · [Direct play's rules and diagnostics panel move into their own feature folder (nothing changes for you) (#122)](modifications/player/2026-12-direct-play-feature-folder.md)
- 2026-12 · [Plain words when the search service limits the searches (#122)](modifications/player/2026-12-search-rate-limit-message.md)
- 2026-12 · [Saving progress and marking watched move into the player feature folder (nothing changes for you) (#122)](modifications/player/2026-12-player-application-folder.md)
- 2026-12 · [The app uses the video player through one contract in src/platform (nothing changes for you) (#122)](modifications/player/2026-12-player-platform-contract.md)
- 2026-12 · [The player no longer warns about the server's mpv player (MpvPrism) (#122)](modifications/player/2026-12-no-mpvprism-warning.md)
- 2026-12 · [The player screen moves into the player feature folder (nothing changes for you) (#122)](modifications/player/2026-12-player-screen-folder.md)
- 2026-12 · [The player's controls and panels move into the player feature folder (nothing changes for you) (#122)](modifications/player/2026-12-player-presentation-folder.md)
- 2026-12 · [The player's rules move into the player feature folder (nothing changes for you) (#122)](modifications/player/2026-12-player-domain-folder.md)
- 2026-12 · [The player's server events move into the player feature folder (nothing changes for you) (#122)](modifications/player/2026-12-player-session-events-folder.md)
- 2026-12 · [The release picker's rules move into the stream start's feature folder (nothing changes for you) (#122)](modifications/player/2026-12-stream-start-release-rules-folder.md)
- 2026-12 · [The stream start shows generic step names, never the debrid service's name (#122)](modifications/player/2026-12-generic-stream-start-steps.md)
- 2026-12 · [The stream start's controller and screens move into its feature folder (nothing changes for you) (#122)](modifications/player/2026-12-stream-start-feature-folder.md)
- 2026-12 · [The stream start's rules move into their own feature folder (nothing changes for you) (#122)](modifications/player/2026-12-stream-start-rules-folder.md)
- 2026-12 · [The Up next countdown goes down and plays the next episode (#122)](modifications/player/2026-12-up-next-countdown-runs.md)
- 2026-12 · [The TV no longer talks to the server's peer-to-peer torrent streaming (#112)](modifications/player/2026-12-no-torrent-streaming.md)
- 2026-12 · ["Retry via server" no longer spins forever](modifications/player/2026-12-start-waits-for-left-episode.md)
- 2026-12 · [Releases the TV can't play are converted by the server](modifications/player/2026-12-server-converts-what-the-tv-cant-play.md)
- 2026-11 · [Direct play starts faster (#55)](modifications/player/2026-11-direct-play-faster-start.md)
- 2026-11 · [Up next card for airing shows, and chapter names (#42)](modifications/player/2026-11-up-next-card-and-chapter-names.md)
- 2026-11 · [Card starts never get stuck; direct play retried three times before the server](modifications/player/2026-11-card-starts-never-stuck-and-direct-play-retries.md)
- 2026-11 · [Direct play of debrid streams: MKV subtitle reader and test build (direct play, phase 1.5)](modifications/player/2026-11-direct-play-phase-1-5-test-build.md)
- 2026-11 · [Episode cards on the anime page start their stream on the card](modifications/player/2026-11-episode-cards-start-in-place.md)
- 2026-11 · [Up next card in the bottom-right corner while the video keeps playing](modifications/player/2026-11-up-next-corner-card.md)

### profiles

- 2026-12 · [The profile screens move into their own feature folder (nothing changes for you) (#122)](modifications/profiles/2026-12-profiles-feature-folder.md)
- 2026-12 · [Subtitle and audio languages, skip filler and time zone are shared with the web](modifications/profiles/2026-12-shared-player-preferences.md)
- 2026-11 · [Favourite button on the anime page and favourites in My Lists (profiles, phase 3)](modifications/profiles/2026-11-profiles-phase-3-favourites.md)
- 2026-11 · [Player preferences per profile, avatars and app texts (profiles, phase 4)](modifications/profiles/2026-11-profiles-phase-4-polish.md)
- 2026-11 · [Profiles on the TV: "Who's watching?", PIN, creating, editing and switching profiles (profiles, phase 1)](modifications/profiles/2026-11-profiles-phase-1-whos-watching.md)
- 2026-11 · [Up to three TVs watching at once: debrid streams play directly by default (profiles, phase 2)](modifications/profiles/2026-11-profiles-phase-2-direct-play-by-default.md)

### subtitles-and-audio

- 2026-12 · [Direct play shows subtitles from the first frame (#59)](modifications/subtitles-and-audio/2026-12-direct-play-subtitles-from-the-first-frame.md)
- 2026-12 · [The server's Spanish translation shows up as a subtitle track](modifications/subtitles-and-audio/2026-12-translated-spanish-track.md)
- 2026-11 · [Direct play reads earlier subtitle lines in fewer requests after a resume (#52)](modifications/subtitles-and-audio/2026-11-direct-play-subtitle-reads-when-resuming.md)
- 2026-11 · [Direct play no longer loses subtitle lines (#45)](modifications/subtitles-and-audio/2026-11-direct-play-lost-subtitle-lines.md)
- 2026-11 · [Preferred audio track chosen at start (#41)](modifications/subtitles-and-audio/2026-11-audio-track-at-start.md)
- 2026-11 · [Preferred subtitle track chosen at start (#35)](modifications/subtitles-and-audio/2026-11-subtitle-track-at-start.md)

### tv-updates

- 2026-12 · [The TV update banner moves into its own feature folder (nothing changes for you) (#114)](modifications/tv-updates/2026-12-tv-updates-feature-folder.md)
- 2026-11 · [TV update banner: confirm before installing (#27)](modifications/tv-updates/2026-11-confirm-before-installing.md)

### webos-platform

- 2026-12 · [Texts end with three periods instead of the ellipsis glyph (#122)](modifications/webos-platform/2026-12-three-period-ellipsis.md)
- 2026-12 · [The TV refreshes what it missed after the server connection comes back (#122)](modifications/webos-platform/2026-12-resync-after-reconnect.md)
- 2026-12 · [The TV gets lighter: CPU and memory measurement (#122, refactor step T-13)](modifications/webos-platform/2026-12-tv-performance.md)
- 2026-11 · [TEST ENVIRONMENT tag in the GA Test app (#32)](modifications/webos-platform/2026-11-ga-test-environment-tag.md)
- 2026-11 · [Test builds that install next to the everyday app](modifications/webos-platform/2026-11-side-by-side-test-build.md)
- 2026-11 · [Up and Down stay in the page, and the page scrolls back to the top](modifications/webos-platform/2026-11-up-down-stay-in-the-page.md)

<!-- END GENERATED INDEX -->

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
