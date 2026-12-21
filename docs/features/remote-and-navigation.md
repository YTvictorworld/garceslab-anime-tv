# Remote, navigation and search
<!-- summary: Remote keys, Magic Remote, the on-screen keyboard and search suggestions -->

The arrow keys, OK and Back work as on Android TV: a D-pad focus engine moves between
controls, and lists glide to the focused card.

## LG remote keys

| Key | In the player | Elsewhere |
| --- | --- | --- |
| Red | Audio & subtitles (press again to close) | |
| Green | Episodes | |
| Yellow | Skip the intro or outro when offered (OK on the floating button does it too, see [Skip intro](episode-tags.md#skip-intro-and-skip-outro)), otherwise show the controls | On a Continue watching card: Mark as watched ([episode progress](episode-progress.md#on-a-continue-watching-card)) |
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
search, profile names and PINs. A keyboard plugged into the TV
types too.

<img src="../images/tv-search.webp" alt="Search with the on-screen keyboard and suggestions" width="800"/>

There is **one search screen**, opened from **Discover › Search anime** and from the round
search button left of the nav bar on the **Anime** tab. It searches the whole AniList catalogue.
Suggestions appear next to the keyboard and results below, updating as
you type (250 ms after the last key, from two letters on). Suggestions come from the server's
title index (`GET /api/v1/search/suggest`), which matches the start of any title or synonym:
"ble" already suggests Bleach, and the line under a suggestion shows the synonym that matched.
OK on a suggestion opens the anime. The results grid is AniList's search, which matches whole
words. Without the index (older server, turned off), suggestions fall back to AniList.

Results that are in the profile's AniList lists show their status under the title, in lilac,
before the year and format: "Watching · Ep 53", "Rewatching · Ep 4", "Paused · Ep 12",
"Dropped · Ep 2", "Planning", "Completed" (the episode is the one reached, shown only when it
says something). Every list counts, custom lists too. Titles that aren't in the lists are
found all the same, just without that line. To search only your own lists, use the search box
of **My Lists**.

<img src="../images/tv-search-list-status.webp" alt="Search results for One Piece: the one in your lists shows Watching · Ep 53 under its title" width="800"/>

The Anime tab's button used to open a second screen that only filtered the
server's library, which has just the titles with downloaded files plus the ones you are
watching, so most searches found nothing (issue #76).

## Tabs

The nav bar's tabs (Anime, Schedule, Discover, Profile, and My Lists) are set up in
`src/composition/tabs/` (`tab-layout.tsx`; the route `app/(app)/(tabs)/_layout.tsx` only
imports it, refactor step T-13 b). A tab **mounts the first time it is opened and then stays
mounted**: switching tabs hides the others (`display: none` on webOS), it doesn't rebuild them.

Each mount and unmount of a tab is written to the debug log (`npm run debug:logs`), for
example `Tab "discover" mounted (mount 1)`. Switching tabs should never log a second mount of
the same tab; if it does, the tabs are being rebuilt (the suspected cause of the black flicker
of #63).

**Not frozen yet.** The refactor plan (§5.5) also wants hidden tabs frozen (no rendering while
hidden). This Expo Router build ignores `freezeOnBlur`; its own way (`activityEnabled`, React's
`<Activity>`) and `react-freeze` both run the hidden tab's effect cleanups and run them again
when it shows, and `activityEnabled` also hides a tab while a page is opened on top of it (an
anime page, the player). On the TV that could move the focus when you come back to a tab, stop
a Continue watching start begun on home, or refresh data at a different moment. It can only be
judged on a TV, so it waits for one: first the mount log above and `tools/tv-perf.sh` on GA
Test (see [testing on a TV](../development/testing-on-tv.md#measuring-cpu-and-memory)), then a
freeze keyed to the selected tab only, with its own TV test.

## Long lists and card images

Refactor step T-13 (c) (plan §5.5: long lists virtualised, images lazy) checked every TV row and
grid. What each one does today:

| List | Virtualised | Card images |
|---|---|---|
| Rows of cards (home, Discover, My Lists shelves, the anime page's episode and character rows: `tv-shelf.tsx`, `tv-episode-shelf.tsx`) | Yes: horizontal `FlatList` with fixed card sizes (`getItemLayout`) | Lazy on webOS |
| Grids (My Lists, search: `tv-media-grid.tsx`) | Yes: `FlatList` by rows | Lazy on webOS |
| The anime page's episode grid (`tv-episode-grid.tsx`) | Paged (a page of episodes at a time) | Lazy on webOS |
| The column of rows on home, Discover and My Lists | No: a handful of rows, each virtualised inside | n/a |
| Schedule (`tv-schedule-screen.tsx`) | No: 7 days of one week, a few episodes each | Episode covers lazy; each day's background art is on screen |
| Seasons row | No: a few seasons | Lazy on webOS |
| Hero, the anime page's banner and cover, the profile pictures | n/a: one at a time, on screen | Loaded at once, on purpose (`priority="high"` for the cover) |

The lazy image is `TVLazyImage` (`src/shared/ui/tv-lazy-image.tsx`, with
`src/lib/webos/viewport-tracker.ts`): on webOS and Tizen a card's image exists only while the card
is within half a screen of view and is dropped a full screen away. It moved to `src/shared/ui`
so every feature uses the same one; it works as before.

**Left as they are, on purpose:** the column of rows is not virtualised, because the remote's
Down arrow moves focus to the next row by its position on screen
([spatial navigation](#lg-remote-keys)), so that row has to exist; unmounting rows off screen
could leave Down with nowhere to go or jump past a row. With a handful of rows the gain is
small. Changing that needs a TV test of its own.

## Not yet verified on a TV

Some remote behaviour has only been checked in desktop Chromium (CH+/CH- delivery, OK in
pointer mode, wheel step sizes). The list is in
[webos/README.md](../../webos/README.md#not-yet-verified-on-a-tv).

## Code and tests

`src/lib/webos/spatial-navigation.ts`, `remote.ts`, `remote-input.ts`,
`src/components/tv/tv-on-screen-keyboard.tsx`. Tests:
`tests/webos-remote-input.test.ts`, `tests/tv-keyboard.test.ts`, `tests/key-batcher.test.ts`.

Search is the `src/features/search` feature (refactor step T-07):

- `presentation/tv-search-screen.tsx`: the screen, used by both routes
  (`app/(app)/(tabs)/discover/search.tsx` and `app/(app)/(tabs)/(library)/search.tsx`).
- `domain/`: where suggestions come from and when the results use the first suggestion's
  full title (`search-suggestions.ts`), and the feature's own types for what the server sends
  (`search-anime.ts`), and which results get a status line (`result-labels.ts`).
- `application/`: the data hooks (`use-anime-search.ts`, `use-search-suggestions.ts`) and the
  port they ask through (`ports.ts`, read from `ports-context.ts`).
- `infrastructure/search-api.ts`: the port with the server (`POST /api/v1/anilist/list-anime`,
  `GET /api/v1/search/suggest`) and the translation of the generated types.
- `src/composition/providers/search-provider.tsx` plugs it in, and opens the anime page when a
  result is chosen.

The statuses come from the `src/features/my-lists` feature, through its root: the profile's
raw AniList collection (`GET /api/v1/anilist/collection/raw`, the same cache entry as the My
Lists screen) turned into a `mediaId → status` map (`useListStatusById`), and the label
(`listStatusLabel`). The My Lists screen lives in the same feature since refactor step T-10
([home-and-schedule.md](home-and-schedule.md#code-and-tests)). Its provider is
`src/composition/providers/my-lists-provider.tsx`.

Tests: `tests/search-suggestions.test.ts`, `tests/search-data.test.ts` (the data hooks with a
fake port, and their cache keys), `tests/search-anime-tab.test.ts` (#76: both buttons open the
catalogue search, a title outside the lists is found, a title in them has its status),
`tests/my-lists-status.test.ts` (the map, the labels and the data hook).
