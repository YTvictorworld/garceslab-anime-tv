# Modifications

Garceslab Anime TV is a modified version of Seanime Tenji (GPL-3.0), derived from
[AlkindiX/seanime-tv](https://github.com/AlkindiX/seanime-tv) at version 0.4.0 (commit
`0df9c6d`). This file is the prominent notice of modifications required by section 5a of the
GPL-3.0. Every change is also in the git history. No MPL-2.0 module has been modified.

Maintained independently since 2026-11 by YTvictorworld.

## Changes

Each change has its own file in [modifications/](modifications/README.md), in a folder per topic,
with its date and the files it touched. This index is generated from those files
(`npm run modifications:index`); don't edit it by hand. To add a change, see
[modifications/README.md](modifications/README.md).

<!-- BEGIN GENERATED INDEX -->

### base-and-branding

- 2026-11 · [First webOS changes, Garceslab Anime branding and project files (phase 0)](modifications/base-and-branding/2026-11-base-phase-0.md)

### ci-and-releases

- 2026-11 · [Nightly and stable release channels (#16)](modifications/ci-and-releases/2026-11-release-channels-nightly-and-stable.md)
- 2026-11 · [Own version 1.0.0, update check and release workflow (#10)](modifications/ci-and-releases/2026-11-versioning-and-releases.md)

### docs-and-contributing

- 2026-11 · [Documentation folder and contribution rules](modifications/docs-and-contributing/2026-11-documentation-and-contribution-rules.md)

### episode-progress

- 2026-11 · [Marking episodes as watched (#51)](modifications/episode-progress/2026-11-marking-episodes-watched.md)
- 2026-11 · [Watched saves retried until the server confirms them (#48)](modifications/episode-progress/2026-11-retried-watched-saves.md)

### episode-tags

- 2026-11 · [Canon, filler and recap tags on episode cards](modifications/episode-tags/2026-11-episode-tags.md)

### home-and-navigation

- 2026-12 · [Time zone setting for the schedule and airing times (#62)](modifications/home-and-navigation/2026-12-time-zone-setting.md)
- 2026-11 · [Seasons row on the anime page (#49)](modifications/home-and-navigation/2026-11-seasons-row.md)

### player

- 2026-11 · [Direct play starts faster (#55)](modifications/player/2026-11-direct-play-faster-start.md)
- 2026-11 · [Up next card for airing shows, and chapter names (#42)](modifications/player/2026-11-up-next-card-and-chapter-names.md)

### profiles

- 2026-11 · [Player preferences per profile, avatars and app texts (profiles, phase 4)](modifications/profiles/2026-11-profiles-phase-4-polish.md)

### subtitles-and-audio

- 2026-12 · [Direct play shows subtitles from the first frame (#59)](modifications/subtitles-and-audio/2026-12-direct-play-subtitles-from-the-first-frame.md)
- 2026-11 · [Direct play reads earlier subtitle lines in fewer requests after a resume (#52)](modifications/subtitles-and-audio/2026-11-direct-play-subtitle-reads-when-resuming.md)
- 2026-11 · [Direct play no longer loses subtitle lines (#45)](modifications/subtitles-and-audio/2026-11-direct-play-lost-subtitle-lines.md)
- 2026-11 · [Preferred audio track chosen at start (#41)](modifications/subtitles-and-audio/2026-11-audio-track-at-start.md)
- 2026-11 · [Preferred subtitle track chosen at start (#35)](modifications/subtitles-and-audio/2026-11-subtitle-track-at-start.md)

### tv-updates

- 2026-11 · [TV update banner: confirm before installing (#27)](modifications/tv-updates/2026-11-confirm-before-installing.md)

### webos-platform

- 2026-11 · [TEST ENVIRONMENT tag in the GA Test app (#32)](modifications/webos-platform/2026-11-ga-test-environment-tag.md)

<!-- END GENERATED INDEX -->

## GPL-3.0 compliance checklist

- [x] **Prominent modification notices with dates (§5a):** this file, `NOTICE`, the README's
      "Credits & License", and the git history (every change is a dated commit).
- [x] **License files untouched:** `LICENSE` (GPL-3.0) and `LICENSES.md` (MPL-2.0 modules) are
      unchanged, and so are the copyright and license notices in the sources. No MPL-2.0 file
      has been modified; if one is, it stays MPL-2.0 and its source stays available here.
- [x] **Same license, no additional restrictions.**
- [ ] **Source for every `.ipk` we distribute (§6):** releases are built only from a version
      tag by `.github/workflows/release.yml`, and each GitHub Release links that tag's source.
      Ticked when the first release is published.
