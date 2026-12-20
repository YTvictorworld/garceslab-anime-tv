# Seasons on the anime page
<!-- summary: The seasons row on the anime page: seasons, movies and OVAs of a franchise with the profile's progress, moving between them on the remote, where the relations come from and their limits -->

An anime page shows a **seasons row** under *Edit entry* / *Favourite* when the anime belongs
to a franchise: its seasons first, then its movies, OVAs, specials, other ONAs and other
series, each group in release order, with the group's name above its first card. For example
*Made in Abyss*: **Seasons** (Season 1, Season 2), then **Movies** (the recap films and *Dawn of
the Deep Soul*, which AniList links into the chain between the two seasons).

<img src="../images/tv-seasons-row.webp" alt="The seasons row on an anime page" width="800"/>

Each card shows the cover, "Season 2 · 2022" (or "Movie · 2020"), the title and, for the
profile in use, the list status and progress: *Watching · 40%*, *Completed*, *Planning*… (*Ep 5*
instead of a percentage while the episode count is unknown). Airing entries have the
Releasing signal and say *Releasing* (or *Not yet released*) when they aren't on the list. The
entry you are on is lilac.

<img src="../images/tv-seasons-row-focus.webp" alt="Season 2 focused in the row" width="800"/>

## On the remote

- **Left / Right** move along the row (it doesn't let focus escape sideways); **Down** goes to
  the tabs (Library, Torrents, Details) and then the episodes; **Up** goes back to *Edit
  entry*.
- **OK** on another entry opens that entry's page **in place of** the current one, on the same
  tab, with focus on that entry in the row. Its episodes, episode tags, Up next and Continue
  watching are that entry's, exactly as if it had been opened from Home or search.
- **Back** leaves the franchise in one press (to Home, search…), however many seasons you went
  through: the row replaces the page instead of stacking pages.

<img src="../images/tv-seasons-switched.webp" alt="Season 2's page opened from the row, focused on its card" width="800"/>

A long franchise scrolls with the focus (One Piece: the series, its films, OVAs and TV
specials):

<img src="../images/tv-seasons-long-franchise.webp" alt="One Piece's row scrolled to its OVAs and specials" width="800"/>

Why a new page instead of swapping the episodes inside the same page: everything on the anime
page (the episode lists, list data, tags, the Play button, what Back from the player returns
to, Up next) already follows the page's entry id. Replacing the page reuses all of it unchanged,
nothing from the previous season can stay behind, and only one anime page is kept in memory.

## Where the seasons come from

The server's `GET /api/v1/anilist/media-details/{id}` (AniList's anime details, fetched
anonymously by the server and cached in its memory) lists one entry's relations. The TV:

1. reads the open entry's relations;
2. follows **PREQUEL** and **SEQUEL** one entry at a time (each step is one request for that
   entry's relations), two requests at a time at most, nearest entries first;
3. stops at **12 steps** from the open entry or **24 requests** per franchise, and shows at most
   **40 entries** (the open one is always kept). Bleach with every Thousand-Year Blood War part
   is 5 steps; Monogatari about 12;
4. adds the **SIDE_STORY** entries of every entry on the chain (movies, OVAs…), without walking
   their own relations. Spin-offs, alternative versions, summaries and characters are left out;
5. an OVA or movie whose only link is **PARENT** walks from its parent, so its row shows the
   seasons too.

Entries the anime page's Details tab already loaded are not asked again, and every missing entry
is asked once: before #118 one entry's request was cancelled and sent again when the Details tab
already had the open entry.

Only each entry's relations are kept (not characters, staff or recommendations), in the app's
memory for the session; a page opened from the row shows its row at once. Nothing is fetched
offline, and the row is hidden then. Cycles and branches meeting again are walked once.

### Grouping and order

- **Seasons:** chain entries in TV, TV short or ONA format (web series are ONA), numbered by
  release date. An ONA with fewer than 4 episodes is a web special, not a season (One Piece's
  one-episode *MONSTERS* is linked as its prequel). A sequel announced without a date takes the
  date of the entry before it.
- **Movies, OVAs, Specials, ONAs, Other series:** everything else, by format, by release date;
  entries without a date go last. A TV series reached only as a side story or through PARENT
  is *Other series*, not a season.
- **Adult entries** are hidden unless the profile allows adult content (the page you are on is
  always shown). Manga, novels and music videos are never shown.
- No row when the anime has no related entries.

## Code and tests

The row is the `seasons` feature, `src/features/seasons/` (see the
[architecture overview](../architecture/overview.md)); other code uses it only through
`@/features/seasons`.

- `domain/franchise.ts`: the walk plan, grouping, order and the progress line
  (pure). Tests: `tests/anime-seasons.test.ts` (chains, branches, cycles, PARENT, movies and
  OVAs, missing dates, adult entries, caps, progress labels).
- `application/use-anime-franchise.ts`: the lazy, capped walk over react-query, which reaches
  the server through the feature's port (`application/ports.ts`: one entry's relations, and the
  same relations when the Details tab already has the entry), read from its own context
  (`application/ports-context.ts`). Test: `tests/seasons-data.test.ts` (cache keys and options,
  two requests at a time, reuse of the Details tab's entry, nothing asked offline).
- `infrastructure/seasons-api.ts`: the `media-details/{id}` request and the translation of the
  server's generated type into the feature's own; `src/composition/providers/seasons-provider.tsx`
  plugs it in for the connected server and is mounted in `app/_layout.tsx`.
- `presentation/tv-seasons-row.tsx`: the row, exported by `presentation/public.ts`;
  the anime page (`src/features/anime-entry/presentation/tv-anime-entry-screen.tsx`, refactor
  step T-10) places it and opens another season (`selectSeason`: it replaces the page and keeps
  the open tab).

**The anime page** is its own feature, `src/features/anime-entry/`, used through
`@/features/anime-entry`: the TV page (`presentation/tv-anime-entry-screen.tsx`, with the
Details tab and "open another season"), its own copies of the server's entry, anime, episode and
AniList details (`domain/anime-entry-types.ts`; `tests/anime-entry-types.test.ts`), the port to
the watch history and AniList's details (`application/ports.ts`, hooks in a fixed object), the
Torrents tab (`presentation/anime-entry-torrent-stream-section.tsx` and `torrent-stream-view.tsx`,
moved from `src/components/features/torrentstream/`; the section is exported by
`presentation/public.ts` for the phone's anime page, see
[stream-start-code.md](stream-start-code.md#the-anime-pages-torrents-tab-in-featuresanime-entry)) and its
implementation (`infrastructure/anime-entry-api.ts`, the same hooks as before), plugged in by
`src/composition/providers/anime-entry-provider.tsx`. The route
`app/(app)/entry/anime/[id]/index.tsx` only renders `AnimeEntryPage`
(`src/components/features/media/anime-entry-page.tsx`, moved unchanged out of the route: it loads
the entry, or the copy kept for offline use; the downloads snapshot is parked with downloads,
[`src/parked/downloads`](../../src/parked/downloads/README.md)), which shows the TV page
or the phone's.

The web interface's anime page doesn't have this row yet; it is a follow-up in the server
repository (`seanime-web`).
