# Garceslab Anime TV documentation

All documentation of the **TV app** lives in this folder. The server and web interface have
their own docs in
[garceslab-anime-server/docs](https://github.com/YTvictorworld/garceslab-anime-server/tree/main/docs)
(including the [self-hosting guide](https://github.com/YTvictorworld/garceslab-anime-server/blob/main/docs/getting-started/self-hosting-webos.md)).

Garceslab Anime TV is derived from Seanime Tenji (© AlkindiX and contributors) and Seanime
(© 5rahim and contributors), under the GPL-3.0; see [Credits & License](../README.md#credits--license).
It is published only for self-hosting with LG webOS TVs: there is no hosted service.

The pages are grouped by topic, one folder per topic. The tables below are generated from each
page's header ([Adding or moving a page](#adding-or-moving-a-page)); don't edit them by hand.

## Getting started

Building the TV app and installing it on a TV.

<!-- BEGIN GENERATED INDEX: getting-started -->

| Page | What it covers |
|---|---|
| [Building and installing the webOS app](getting-started/building-webos.md) | Building the `.ipk`, installing it on a TV, test builds, releases |

<!-- END GENERATED INDEX: getting-started -->

## Features

What the TV app does, and how each feature behaves.

<!-- BEGIN GENERATED INDEX: features -->

| Page | What it covers |
|---|---|
| [Audio: which track starts](features/audio-tracks.md) | Which audio track starts: the preferred language over the file's default, unplayable tracks skipped, when the choice is made and when a manual choice is kept |
| [Direct play of debrid streams](features/direct-play.md) | Direct play of debrid streams, subtitles read from the MKV, retries, up to three viewers |
| [Episode progress: when an episode counts as watched](features/episode-progress.md) | When an episode counts as watched (at its ending credits or 85 %, whichever comes first; never when leaving earlier), how a failed "watched" save is retried (while watching, when leaving the player, on the next start), and marking episodes watched yourself: the eye in the player's controls and on episode rows, "Mark as watched and continue", hold OK on Continue watching cards |
| [Resume position of each episode](features/episode-resume.md) | Every episode resumes from its own saved position (Continue watching cards and hero, the anime page, the player), with the server's per-episode route and the watch history as the fallback for older servers; the progress bar and "watched" rules |
| [Episode tags, Skip filler and Up next](features/episode-tags.md) | CANON / FILLER / RECAP / MIX pills, Skip filler and recaps, the Up next card (when it comes up, airing shows, the "airs ..." note), chapter names and the floating Skip intro / Skip outro button |
| [Home, anime page and Schedule](features/home-and-schedule.md) | Home screen, Continue watching and Upcoming cards, the anime page, episode cards that start in place, the Schedule calendar, the Time zone setting, the visual refresh |
| [Player code map](features/player-code.md) | Where the player's code lives after the refactor (T-08): the player feature's layers, what is still in src/lib/player, and why |
| [Profiles on the TV](features/profiles.md) | "Who's watching?", PINs, creating and editing profiles on the TV, the avatar switcher, per-profile player preferences, favourites |
| [Remote, navigation and search](features/remote-and-navigation.md) | Remote keys, Magic Remote, the on-screen keyboard and search suggestions |
| [Seasons on the anime page](features/seasons.md) | The seasons row on the anime page: seasons, movies and OVAs of a franchise with the profile's progress, moving between them on the remote, where the relations come from and their limits |
| [Releases the server converts for the TV](features/server-conversion.md) | The TV's part of the server's video conversion (server #100, PR 3): it keeps playing the debrid link as it is and hands a release to the server only when this TV can't play it (Hi10p, DTS/TrueHD/FLAC 5.1 audio only, no seek index); the server decides, a converted stream plays as HLS, and text read from image subtitles (OCR) shows as a subtitle track |
| [Stream start code map](features/stream-start-code.md) | Where the stream start's code lives after the refactor (T-09): the stream-start feature's rules, and the anime page's Torrents tab, which lives in features/anime-entry |
| [Streaming: debrid only](features/streaming.md) | The TV streams episodes through the debrid service (TorBox) only and never calls the server's parked peer-to-peer torrent streaming |
| [Spanish subtitles translated by the server](features/subtitle-translation.md) | The server's automatic Spanish translation as a subtitle track on the TV: "Español latino (traducción automática)" in the subtitle list with its progress, lines filling in as they are translated, the automatic switch for profiles that want it, never over your own pick |
| [Subtitles: which track starts](features/subtitles.md) | Which subtitle track starts: preferred languages per profile, how tracks are matched (codes, regions, names, forced and signs & songs), the Spanish-first default and the one-time move from the old English default |
| [TV updates: confirm before installing](features/tv-updates.md) | The update banner: installing a new build only after confirming on the TV, See what's new, Settings → Updates, the server API it uses |

<!-- END GENERATED INDEX: features -->

## Architecture

How the app is put together, and the rules CI checks about it.

<!-- BEGIN GENERATED INDEX: architecture -->

| Page | What it covers |
|---|---|
| [Folder rules (ESLint)](architecture/folder-rules.md) | The folder rules of the refactor that ESLint checks (`npm run lint`): which folder may import which, and the list of inherited exceptions that can only shrink |
| [Architecture overview (the refactor's target)](architecture/overview.md) | Where the TV app's code is going in the refactor (features, shared, platform, composition), the rules between them, and how unused features are parked |

<!-- END GENERATED INDEX: architecture -->

## Development

Working on the code: the checks CI runs and testing on a real TV.

<!-- BEGIN GENERATED INDEX: development -->

| Page | What it covers |
|---|---|
| [Code checks: types, import cycles and texts](development/code-checks.md) | The typecheck, the import-cycle check and the ellipsis-glyph test CI runs on every pull request, and how to fix what they report |
| [Testing on a real TV](development/testing-on-tv.md) | The real-TV test for UI behaviour changes: the `needs-tv-test` / `tv-tested` labels, asking for a test, the GA Test app CI builds for it, what to check on the TV, measuring CPU and memory with `tools/tv-perf.sh` |

<!-- END GENERATED INDEX: development -->

Outside this folder:

| Page | What it covers |
|---|---|
| [../webos/README.md](../webos/README.md) | The full webOS reference: playback and formats, relay service, device info, debug logs, what is not yet verified on a TV |
| [../tizen/README.md](../tizen/README.md) | Samsung Tizen build (untested on a TV) |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Issue first, the pull request checklist and the "(WIP)" rule, self-review before pushing, where code goes and the refactor rules, squash merges and Conventional Commit PR titles that users understand, running the checks |
| [../AGENTS.md](../AGENTS.md) | Guide for AI coding agents: layout, commands, checks, screenshots, privacy |
| [../MODIFICATIONS.md](../MODIFICATIONS.md) | Every change compared with Seanime Tenji 0.4.0, with dates (GPL-3.0 §5a): an index of [../modifications/](../modifications/README.md), one file per change, which says how to add one |
| [../LICENSES.md](../LICENSES.md) and [../NOTICE](../NOTICE) | Licences of the app and its modules, third-party data |

Screenshots used by the docs are in [images/](images/). They come from test setups with made-up
profiles; anime titles and art are AniList's public data.

## Releases

Versions, release channels and how a release is cut.

<!-- BEGIN GENERATED INDEX: releases -->

| Page | What it covers |
|---|---|
| [Releasing](releases/releasing.md) | Versions (1.0.0 onwards, server and TV together), the nightly and stable channels (nightly assets and their JSON formats for updaters), cutting a release with the workflow, verifying it, rolling back |

<!-- END GENERATED INDEX: releases -->

## Adding or moving a page

- A page goes in the topic folder that fits it, `docs/<topic>/<page>.md`, with an English file
  name in lower case with hyphens. A new topic is a new folder plus a section here with its two
  `GENERATED INDEX` marker lines.
- It starts with a two-line header, the title and a one-line summary for the tables above:

  ```markdown
  # Episode tags, Skip filler and Up next
  <!-- summary: CANON / FILLER / RECAP / MIX pills, Skip filler and recaps, the Up next card -->
  ```

- Screenshots go in [images/](images/), linked from a page as `../images/<name>.webp`.
- Then run `npm run docs:index` (rewrites the tables) and `npm run links:check` (finds relative
  links that point to a file that doesn't exist, for example after moving a page). CI runs
  both, with `npm run docs:check` for the tables. Links to a heading (`page.md#heading`) are
  checked only up to the page for now.

## Roadmap

- **1.0 release:** the `.ipk` and its checksum on GitHub Releases, built from a git tag
  ([how](releases/releasing.md)).
- **Self-hosted subtitle translation (planned):** an optional service on your own Garceslab
  Anime server that translates a release's subtitles into the profile's language when no release
  has them, so nothing is sent to a third-party translation service. The TV would show the
  translated track like any other. It is not designed in detail yet and will get its own doc
  here when work starts.
- **Own app id** instead of the inherited `app.seanime.tenji`.
