# Episode tags, Skip filler and Up next
<!-- summary: CANON / FILLER / RECAP / MIX pills, Skip filler and recaps, the Up next card (when it comes up, airing shows, the "airs ..." note), chapter names and the floating Skip intro / Skip outro button -->

## Tags

Episode cards can carry a pill in the top-right corner of the art: **CANON** (muted lilac
outline), **FILLER** (orange), **RECAP** (grey) or **MIX**. They come from MyAnimeList data
through the Garceslab Anime server (`GET /api/v1/anime/episode-tags/{id}`, see the server's
[docs/features/episode-tags.md](https://github.com/YTvictorworld/garceslab-anime-server/blob/main/docs/features/episode-tags.md))
and appear only for a show with at least one filler or recap episode.

<img src="../images/tv-episode-tags.webp" alt="Episode cards with FILLER, RECAP and CANON tags" width="800"/>

- Where: the anime page (library, Torrents and online lists), **Continue watching** cards, the
  home hero's continue slide, the player's top bar, its *Next episode* button and the Up next
  card.
- The first visit of a show starts the server's fetch; the pills appear a few seconds later
  (the app asks again every 4 s for about two minutes). Requests are limited to three at a time.
- No data (no MyAnimeList id, an older server, the APIs down) means no pills and no message.
  Specials have no pill. Shows that MyAnimeList and AniList number differently can get shifted
  pills.

## Skip filler and recaps

A player setting (*Settings*, off by default, follows the profile). Auto next and the *Next
episode* button jump over FILLER and RECAP episodes to the next one that isn't, e.g. "Next:
Episode 110 (skipping filler episodes 64–109)". MIX episodes are kept. Without tags, next is the
usual next episode.

## Up next

With *Auto next episode* on, a small card comes up in the **bottom-right corner** while the
episode keeps playing. It shows the next episode's art, name and tag, what *Skip filler and
recaps* skips, and a **Next episode** button that fills up over 15 seconds and then plays it.
*Watch credits* (or Back) hides it until the episode ends, when it comes back with a 10-second
countdown; *Cancel* stops it for this episode.

The countdown runs on its own timer (`src/features/player/domain/up-next-countdown.ts`), so the player
re-rendering while the video plays can't hold it: before (#94) it stayed at "15 seconds" through
the credits and the next episode never started by itself.

**When it comes up** (`src/features/player/domain/up-next.ts`), never in the first half of the episode or
during its opening:

1. When the **ending** starts: the ED from the file's chapters or AniSkip, if it starts in the
   last three minutes.
2. Else when the **next-episode preview** starts, from a chapter named like one (Preview, Next
   Episode Preview, Avance, 予告...).
3. Else in the **last 90 seconds**. An anime episode's last minute and a half is its credits and
   preview (One Piece: about two minutes of credits, then the preview), so the card shows during
   the credits rather than after them. A debrid link played directly often has no chapters, and
   AniSkip has no ED for many episodes, so this rule is the common one.
4. At the latest in the last 20 seconds.

With *Auto skip OP / ED* on, the ED doesn't count (it is skipped); the preview and the 90 seconds do.

**Only when there is a next episode to play** (`src/lib/player/next-episode-availability.ts`).
For a stream the player has no episode list, and AniList has no episode count for a show still
airing, so the airing schedule decides: an episode before the one that airs next, or one whose
airing time has passed, is offered. Downloaded files play whatever the schedule says. Before
this, an airing show played from a stream (One Piece, issue #39) never had a next episode, so
neither the card nor the *Next episode* button showed.

**When the next episode hasn't aired** (issue #18), there is no card, no countdown and no *Next
episode* button. Instead, at the moment the card would have come up, a small note sits in the
same corner: "Episode 1128 airs Sun, Dec 7, 9:30 AM". It uses the Schedule's time zone
(Settings → General → Time zone, see [home-and-schedule.md](home-and-schedule.md#time-zone)) and format, and says "Episode N hasn't aired
yet" when the schedule doesn't give a time. The note can't be focused, doesn't move focus, and
hides when the episode is paused. A finished show's last episode shows neither card nor note.

With *Skip filler and recaps* on, the target is the next episode that isn't filler or recap: if
that one hasn't aired, the note names it ("Episode 11 airs ...") and nothing plays. It never falls
back to an aired filler episode. With the option off, the next episode plays once it has aired,
filler or not. A finished show that ends on filler still offers its next episode.

### Chapter names

The Skip intro / Skip ending buttons and the card read the file's chapters through
`src/features/player/domain/chapter-types.ts`, a small table of whole-word patterns on the name in lower
case, without accents or punctuation:

| Kind | Names (examples) |
| --- | --- |
| Opening | Intro, Opening, OP, OP1, OP 2, Opening Song/Theme, Opening Credits, Apertura, Abertura, Vorspann, Générique de début, オープニング |
| Ending | Outro, Ending, ED, ED1, ED 2, Ending Song/Theme, Credits, Staff Credits, End Credits, Créditos, Cierre, Encerramento, Abspann, Générique de fin, エンディング |
| Preview | Preview, Next Episode Preview, Next Episode, Next Time, Avance, Adelanto, Vorschau, 予告, 次回予告 |
| By position | Générique: the opening in the first half, the ending in the second |
| Content (never skipped) | names starting with Part A/B, Avant, Cold Open, Recap, Previously on, Prologue, Epilogue; アバン |

Chapters come first and AniSkip fills in what they lack. The chapters of a debrid link played
directly are read from the MKV on the TV (`src/features/direct-play/domain/mkv/`) and reach the skip buttons the
same way as the server's. The player logs (debug) which source gave the opening and the ending,
or why AniSkip wasn't asked (no MAL id or episode number).

<img src="../images/tv-up-next.webp" alt="The Up next card skipping filler episodes" width="800"/>

For auto-selected torrent and debrid streams the next episode starts **inside the player**, with
its own loading screen; the old stream ends as the new one starts.

## Skip intro and Skip outro

On the TV, when the opening starts, a single **Skip intro** button appears on its own over the
video, in the bottom-right corner: no card and no controls bar. It has the focus at once, so
**one OK press** skips the opening (and never also pauses). It stays for the **whole opening**
and fades out when the opening ends or once it is used. The ending gets the same **Skip outro**
button, but when the Up next card shows, the card wins. With *Auto skip OP / ED* on, nothing is
shown and the opening and ending are skipped as before. The times come from the chapters first,
then AniSkip (above).

| Before | After |
|---|---|
| <img src="../images/tv-skip-intro-before.webp" alt="Before: nothing over the video during the opening" width="400"/> | <img src="../images/tv-skip-intro.webp" alt="After: the Skip intro button in the bottom-right corner" width="400"/> |

While it shows, the other keys keep their job: **Left / Right** seek (and bring up the controls
on the seek bar), **Up / Down** show the controls, and the colour, media and number keys work as
usual. When the controls are open the floating button hides and the skip pill is in the
controls row, as before; when they hide again during the opening, the button comes back with
the focus. **Back** on it shows the controls and puts the button away for this opening (the
pill stays in the row), so the next Backs hide the controls and leave as usual. It never shows
over a panel (audio and subtitles, episodes, settings), the "Mark as watched?" card, the
early-skip prompts or a dialog (such as "Direct play failed"), so it never takes their focus; when it goes, the focus returns
to where it was (the hidden controls, the controls, or the panel that opened). Skipped or put
away, it doesn't come back for that opening unless you seek out of it and back in.

**Subtitles are never covered or moved:** the button sits above the subtitle area, higher than
two lines of bottom subtitles at the chosen size and never lower than the bottom 22 % of the
screen (where ASS dialogue drawn by libass sits, whatever the size setting). Moving the
subtitles up instead would need each renderer (text lines, the libass canvas, PGS images) to
shift and redraw while the button shows, and would push top-positioned signs too; leaving them
alone is simpler and can't break them.

With the Magic Remote pointer, moving it shows the controls, so the pill in the row is the one
to click. On the phone, the small skip button keeps its first 15 seconds of the opening or ending,
as before: it sits low over the video and the subtitles and can't be put away.

## Code and tests

The tags are a feature of their own, `src/features/episode-tags/` (refactor step T-07; see the
[architecture overview](../architecture/overview.md#status)). Other code uses it only through
its root, `@/features/episode-tags`:

- `domain/episode-tags.ts`: the kinds, labels, spoken names and colours, which tags to show
  (`visibleEpisodeTags`) and when to ask the server again;
- `domain/next-episode.ts`: Skip filler and recaps (`planNextEpisode`) and the "Next: Episode
  110 (skipping filler episodes 64–109)" line;
- `application/ports.ts`: what the feature needs from the server, as plain functions
  (`fetchEpisodeTags(mediaId)`) and the server it talks to;
- `application/ports-context.ts`: the feature's own React context holding that port;
- `application/use-episode-tags.ts`: the data hooks `useEpisodeTags` (an anime's tags) and
  `useEpisodeTag` (one episode's), with React Query and the port from the context; one cache
  entry per anime and server (`["episode-tags", mediaId, serverUrl]`);
- `infrastructure/episode-tags-api.ts`: the port implemented with the server's API (a few
  requests at a time through `src/shared/utils/request-limit.ts`), and the translation of the
  server's generated type into the feature's own (if the server changes it,
  `npm run typecheck` fails there);
- `contracts/index.ts` and `contracts/hooks.ts`: what other code may use; `index.ts` re-exports
  them and `presentation/public.ts`;
- `presentation/tv-episode-tag-pill.tsx`: the CANON / FILLER / RECAP / MIX pill, and
  `presentation/tv-episode-tag-for.tsx`: the home hero's pill that fetches its own tags;
- `src/composition/providers/episode-tags-provider.tsx`: puts the server implementation in the
  feature's context, for the server the app is connected to; mounted in `app/_layout.tsx`.

Up next and the chapter names belong to the player: `src/features/player/presentation/tv-up-next-card.tsx` (the card and the
airing note), `src/features/player/domain/up-next.ts`, `src/lib/player/next-episode-availability.ts`,
`src/features/player/domain/chapter-types.ts`, `src/features/player/domain/up-next-countdown.ts` (the countdown's timer). The floating
skip button is `src/features/player/presentation/tv-skip-button.tsx`, with its rules in
`src/features/player/domain/skip-button.ts` (when it shows, where it sits) and the keys with the
controls hidden in `src/features/player/domain/hidden-controls-keys.ts`; the *Skip filler and recaps* setting is in
`src/features/player/presentation/tv-player-panel.tsx` and `src/features/player/application/player-preferences.ts`.

Tests: `tests/episode-tags.test.ts`, `tests/episode-tags-data.test.ts` (the data hooks with a
fake port in the context), `tests/next-episode-tags.test.ts`, `tests/up-next.test.ts`,
`tests/up-next-one-piece.test.ts`, `tests/up-next-countdown.test.ts`, `tests/next-episode-availability.test.ts`,
`tests/chapter-types.test.ts`, `tests/skip-button.test.ts`, `tests/hidden-controls-keys.test.ts`. (`tests/tag-filter.test.ts` is about the search's genre tags,
not episode tags.)
