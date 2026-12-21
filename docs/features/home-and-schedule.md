# Home, anime page and Schedule
<!-- summary: Home screen, Continue watching and Upcoming cards, the anime page, episode cards that start in place, the Schedule calendar, the Time zone setting, the visual refresh -->

## Home

<img src="../images/tv-home.webp" alt="The TV home screen" width="800"/>

- **The hero** starts with the shows to continue watching, then fills up to 8 slides with what
  is trending on AniList. **Continue watching** cards and the hero's *Play*/*Resume* start the
  episode without leaving the home screen.
- **Upcoming** cards at the end of Continue watching for airing shows you're caught up on
  ("Next: Episode 8", the airing time in your [time zone](#time-zone) and a countdown). When it airs, the
  card turns into a *New episode* card that plays it.
- A **Trending now** row, and a round **search button** left of the nav bar. It opens the same
  search as Discover's: the whole AniList catalogue, not only your library
  ([search](remote-and-navigation.md#on-screen-keyboard-and-search)).
- Progress bars and resuming follow one rule: from 10 seconds in up to 90 %, from **each
  episode's own saved position** ([episode resume](episode-resume.md)).
- **Order of Continue watching** (the row and the hero's first slides): the server theme's
  *Continue watching* order when it sets one; otherwise **most recently watched first**, so the
  show you were just watching is the first card, however old it is (before, the default was the
  newest air date first, which pushed a show from 2004 to the end of the row, off-screen).
  Shows you haven't watched on this server yet come last, and shows watched at the same time go
  A to Z by title (both used to come out Z to A). Until the watch history has loaded, the row
  keeps the server's order instead of sorting by title first and then again.

  | Before (newest air date first) | After (last watched first) |
  |---|---|
  | <img src="../images/tv-continue-watching-order-before.webp" alt="Before: Continue watching starts with Dandadan and the 2004 show watched last is off-screen" width="400"/> | <img src="../images/tv-continue-watching-order.webp" alt="After: BLEACH, watched last, is the first card and the first hero slide" width="400"/> |

## Anime page

<img src="../images/tv-anime-page.webp" alt="An anime page with the Releasing badge" width="800"/>

- A tall banner faded into the page, the **Releasing** badge on airing anime, the *Favourite*
  pill and the entry editor (*Add to list* / *Edit entry*).
- The **seasons row**: the franchise's seasons, movies and OVAs with the profile's progress;
  OK opens another one ([seasons.md](seasons.md)).
- **Episode cards start in place:** OK on an episode in the Torrents tab shows the server's steps
  on that card ("Searching for a release…", "Preparing…", see
  [the step names](streaming.md#stream-start-steps)) with *Back to cancel*. While one starts,
  OK on another card says "Episode N is already starting. Press Back to cancel it first." A
  failure turns the card red with the reason (OK tries again).

<img src="../images/tv-episode-card-start.webp" alt="An episode card starting playback" width="800"/>

## Schedule

The nav bar's **Schedule** tab is the web's release calendar as a **week grid**: seven day
columns (Monday to Sunday), today outlined in lilac, each day listing its episodes with a small
cover, the airing time in your [time zone](#time-zone), the title, the episode and whether it has aired or
been watched. *Previous week*, *This week* and *Next week* move up to four weeks either way.
Arrows move up and down a day and across days (empty days are skipped); focus starts on the next
episode to air; OK opens the anime and Back returns to the same episode. The list comes from the
server's schedule for the profile.

<img src="../images/tv-schedule.webp" alt="The Schedule week calendar" width="800"/>

## Time zone

**Settings → General → Time zone** picks the time zone of every time the app shows: the
Schedule's days ("Today", "Tomorrow", which column an episode is in) and times, the airing
times on *Upcoming* cards, and the player's "Episode N airs ..." note
([episode-tags.md](episode-tags.md)).

- **Automatic** (the default) uses the TV's own time zone. The row says which one and its
  offset, e.g. "Automatic (America/Adak, UTC-10)", so a TV set to the wrong zone is easy to
  spot. The TV's menu only offers its country's zones: a US TV has nothing for someone in
  Santo Domingo (UTC-4 all year; "New York" is an hour off in winter).
- **A zone from the list:** *Suggested* first (Santo Domingo, Puerto Rico, the main US zones,
  Mexico City, Bogotá, Caracas, Buenos Aires, Madrid, Tokyo, UTC), then every zone by region
  (Americas, Atlantic, Europe, Africa, Asia, Australia & Pacific), each with its city, name and
  current offset, sorted by offset. Up and Down move through the list, OK picks a zone and goes
  back to Settings; the current choice has a check and starts focused. The list is the
  platform's (`Intl.supportedValuesOf`, Chromium 99+) or, on older TVs such as webOS 23
  (Chromium 94), a built-in list of about 100 zones; zones the TV doesn't know are left out.
- **It follows the profile** with the player preferences ([profiles.md](profiles.md)), so it is
  the same on every TV. It is saved in a request of its own: a server too old to know it
  refuses only that one, and the choice then stays on this TV.

<img src="../images/tv-settings-time-zone.webp" alt="Settings with the Time zone row on Automatic" width="800"/>

<img src="../images/tv-time-zone.webp" alt="The Time zone list: Automatic, then suggested zones" width="800"/>

Which zone wins: the profile's choice, then the build option `EXPO_PUBLIC_TV_TIME_ZONE`
(a local option older hand-made builds used; CI builds don't set it; Automatic then says "set
by this build"), then the TV's zone. A saved zone this TV doesn't know is ignored (the row
says so) and the next one is used.

## Visual refresh

The anime page, cards and rows borrow the web app's look in the lilac Garceslab Anime colours:
ambient backdrop, web-like card gradients, the *Releasing* badge, web-like titles and spacing.
Each effect has its own switch in `src/lib/tv/visual-flags.ts`; turn any of them off for a build
with `EXPO_PUBLIC_TV_VISUAL_OFF=ambientBackdrop,cardGradients npm run build:webos` (`all`
restores the earlier look). None of them uses blur or shadows on cards.

## Code and tests

**The home screen** (the Anime tab) is its own feature, `src/features/home/` (refactor step T-10),
used through `@/features/home`: the TV screen (`presentation/tv-library-screen.tsx`), the
trending rules (`domain/tv-home-feed.ts`), its own copies of the server's anime, episode,
Continue watching item and library list (`domain/home-types.ts`, which fit the server's both
ways; `tests/home-types.test.ts`), the port to the watch history, the library with Continue
watching and AniList's trending shows (`application/ports.ts`) and its implementation
(`infrastructure/home-api.ts`, the same hooks as before), plugged in by
`src/composition/providers/home-provider.tsx`. Its search button opens the search route,
whose screen is `@/features/search`'s one search screen. The "On the server" row still reads
the offline module (`src/lib/offline`), which T-11 parks. The route
`app/(app)/(tabs)/(library)/index.tsx` only picks the TV screen or the phone's library
(`src/components/features/anime/mobile-library-screen.tsx`, not built by CI).

**Discover** is its own feature, `src/features/discover/` (refactor step T-10), used through
`@/features/discover`: the TV screen (`presentation/tv-discover-screen.tsx`), the seasons of the
"Top of" and "Best of" shelves (`domain/seasons.ts`), its own copy of the server's anime type
(`domain/discover-anime.ts`, which fits the server's both ways; `tests/discover-types.test.ts`),
the port to the server's AniList lists (`application/ports.ts`, hooks in a fixed object) and its
implementation (`infrastructure/discover-api.ts`, around the existing hooks of
`src/components/features/discover/discover-queries.ts`), plugged in by
`src/composition/providers/discover-provider.tsx`. The route `app/(app)/(tabs)/discover/index.tsx`
only picks the TV screen or the phone's (`src/components/features/discover/mobile-discover-screen.tsx`,
not built by CI; it still shows manga titles from AniList, which open "not available" since manga
is parked, [`src/parked/manga`](../../src/parked/manga/README.md)).

**Schedule** is its own feature too, `src/features/schedule/`, used through `@/features/schedule`:
the TV screen (`presentation/tv-schedule-screen.tsx`), the week and day rules with the schedule's
own copy of the server's schedule item (`domain/schedule-days.ts`, moved from `src/lib/tv/`;
`tests/schedule-types.test.ts`), the port to the server's schedule and the profile's collection
(`application/ports.ts`) and its implementation (`infrastructure/schedule-api.ts`, the same
request as before), plugged in by `src/composition/providers/schedule-provider.tsx`. The route
`app/(app)/(tabs)/schedule/index.tsx` only picks the TV screen or the phone's
(`src/components/features/schedule/mobile-schedule-screen.tsx`, not built by CI).

**My Lists** is in `src/features/my-lists/` (refactor step T-10), used through
`@/features/my-lists`, next to "is this anime in my lists?" (the `mediaId → status` map search
uses, `contracts/`): the TV screen (`presentation/tv-my-lists-screen.tsx`), its own copies of the
server's lists, entries, tags and favourites (`domain/my-lists-types.ts`, which fit the server's
both ways; `tests/my-lists-types.test.ts`), the screen's port to the collection, its tags and the
profile's favourites (`MyListsScreenPorts` in `application/ports.ts`, hooks in a fixed object) and
its implementation (`infrastructure/my-lists-screen-api.ts`, the same hooks as before), plugged in
by `src/composition/providers/my-lists-provider.tsx`. The route
`app/(app)/(tabs)/(profile)/my-lists.tsx` only picks the TV screen or the phone's
(`src/components/features/my-lists/mobile-my-lists-screen.tsx`, not built by CI).

**Settings** (the TV's Settings tab: General with the time zone, Updates, Server, the connection
and logs diagnostics, Account) is in `src/features/settings/` (refactor step T-10), used through
`@/features/settings`: the screen, the time zone screen and the debug log receiver drawer
(`presentation/`), the port to the live connection's state and the server's status request (the
connection test) (`application/ports.ts`, with its own copies of the connection's types;
`tests/settings-types.test.ts`) and its implementation (`infrastructure/settings-api.ts`, the same
atoms and request as before), plugged in by `src/composition/providers/settings-provider.tsx`.
The routes `app/(app)/(tabs)/(profile)/index.tsx` (the TV screen or the phone's profile,
`src/components/features/profile/mobile-profile-screen.tsx`, not built by CI) and
`app/(app)/tv-time-zone.tsx` only import screens.

`src/components/tv/tv-hero-carousel.tsx`, `tv-continue-card.tsx`, `tv-episode-card.tsx`,
`src/features/settings/presentation/tv-time-zone-screen.tsx`; the time zone rules in `src/lib/time-zone.ts`
and the setting in `src/lib/use-app-time-zone.ts`. Tests: `tests/tv-home-feed.test.ts`, `tests/home-types.test.ts`,
`tests/tv-upcoming-episodes.test.ts`, `tests/tv-continue-start.test.ts`,
`tests/card-start-race.test.ts`, `tests/tv-schedule-days.test.ts`, `tests/schedule-types.test.ts`, `tests/discover-types.test.ts`, `tests/my-lists-types.test.ts`, `tests/settings-types.test.ts`, `tests/tv-visual-flags.test.ts`,
`tests/time-zone.test.ts`.

`tests/card-start-race.test.ts` renders the old card-start pattern with react-dom's real
scheduler. Its cases don't depend on timing: a check that "waits for a request" answers only
after React has committed the re-render with "preparing" set (a fixed timer raced that render
and lost on a loaded CI runner), and every case also runs with the event loop stalled for 20 ms
after the check is sent.
