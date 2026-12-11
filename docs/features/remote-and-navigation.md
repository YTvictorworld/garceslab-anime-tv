# Remote, navigation and search
<!-- summary: Remote keys, Magic Remote, the on-screen keyboard and search suggestions -->

The arrow keys, OK and Back work as on Android TV: a D-pad focus engine moves between
controls, and lists glide to the focused card.

## LG remote keys

| Key | In the player | Elsewhere |
| --- | --- | --- |
| Red | Audio & subtitles (press again to close) | |
| Green | Episodes | |
| Yellow | Skip the intro or outro when offered, otherwise show the controls | On a Continue watching card: Mark as watched ([episode progress](episode-progress.md#on-a-continue-watching-card)) |
| Blue | Settings | |
| Info | Show or hide playback stats | |
| Stop | Leave the player and end the stream (Back keeps it running); leaving before the credits and 85 % never marks the episode watched | |
| CH+ / CH- | Next / previous episode | Page up / down through a list or grid |
| 0 to 9 | Jump to 0 %, 10 % … 90 % of the episode | Type into a text field or PIN keypad |
| Play, Pause, ⏩, ⏪ | Play, pause, move the seek target | |

## Magic Remote

- Moving the pointer shows the player controls; clicking the video pauses or plays; clicking or
  dragging the timeline seeks.
- Press the wheel (OK) on a row and move the pointer to drag it; the wheel scrolls the page
  (then rows that only scroll sideways).
- Focus follows the pointer; when it hides, the D-pad highlight comes back.

Back on the first screen shows the system's exit popup.

On the anime page, each episode's watched eye sits under its art, so **Down** from an episode
moves to its eye (OK toggles it); **Up** or **Back** returns to the episode, **Down** goes on to
the next row or section as Down from the episode did, and **Left / Right** move to the eyes of
the neighbouring episodes in the row (nowhere at the row's ends). Left / Right on the episodes
themselves move between episodes and never stop on an eye. This is a small rule in the focus
engine (`registerFocusSatellite` in `src/lib/webos/spatial-navigation.ts`): the eye is its
card's "satellite", reached only with Down from it. In the player's controls, the same eye sits right after **Audio & subtitles**
(Left / Right to it, OK toggles the playing episode; see
[episode progress](episode-progress.md#the-eye-in-the-players-controls)). On a Continue watching card, **hold OK** and let go to mark it watched; see
[episode progress](episode-progress.md#the-eye-on-the-anime-pages-episodes).

## On-screen keyboard and search

The LG system keyboard hands its text to the page only when it closes, so the app has **its own
keyboard**: a letter grid for the remote (A–Z, 0–9, Space, Delete, Clear). It is used for
Discover › Search, the library search, profile names and PINs. A keyboard plugged into the TV
types too.

<img src="../images/tv-search.webp" alt="Search with the on-screen keyboard and suggestions" width="800"/>

In **Discover › Search**, suggestions appear next to the keyboard and results below, updating as
you type (250 ms after the last key, from two letters on). Suggestions come from the server's
title index (`GET /api/v1/search/suggest`), which matches the start of any title or synonym:
"ble" already suggests Bleach, and the line under a suggestion shows the synonym that matched.
OK on a suggestion opens the anime. The results grid is AniList's search, which matches whole
words. Without the index (older server, turned off), suggestions fall back to AniList.

The library search (the round button left of the nav bar) searches the profile's own lists.

## Not yet verified on a TV

Some remote behaviour has only been checked in desktop Chromium (CH+/CH- delivery, OK in
pointer mode, wheel step sizes). The list is in
[webos/README.md](../../webos/README.md#not-yet-verified-on-a-tv).

## Code and tests

`src/lib/webos/spatial-navigation.ts`, `remote.ts`, `remote-input.ts`,
`src/components/tv/tv-on-screen-keyboard.tsx`. Tests:
`tests/webos-remote-input.test.ts`, `tests/tv-keyboard.test.ts`, `tests/key-batcher.test.ts`.

Search is the `src/features/search` feature (refactor step T-07):

- `presentation/`: the two screens, `tv-search-screen.tsx` (Discover › Search) and
  `tv-library-search-screen.tsx` (the library search).
- `domain/`: where suggestions come from and when the results use the first suggestion's
  full title (`search-suggestions.ts`), and the feature's own types for what the server sends
  (`search-anime.ts`).
- `application/`: the data hooks (`use-anime-search.ts`, `use-search-suggestions.ts`) and the
  port they ask through (`ports.ts`, read from `ports-context.ts`).
- `infrastructure/search-api.ts`: the port with the server (`POST /api/v1/anilist/list-anime`,
  `GET /api/v1/search/suggest`) and the translation of the generated types.
- `src/composition/providers/search-provider.tsx` plugs it in, and opens the anime page when a
  result is chosen.

Tests: `tests/search-suggestions.test.ts`, `tests/search-data.test.ts` (the data hooks with a
fake port, and their cache keys).
