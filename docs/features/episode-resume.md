# Resume position of each episode
<!-- summary: Every episode resumes from its own saved position (Continue watching cards and hero, the anime page, the player), with the server's per-episode route and the watch history as the fallback for older servers; the progress bar and "watched" rules -->

Every episode keeps **its own** saved position. Opening another episode of the same show no
longer hides where you left the one before: the Continue watching card, the home hero, the
anime page's episode list and the player all use the episode's own position.

Example (a real case): episode 6 left at 11:13 of 23:18 (673 of 1398 s), then episode 5 opened
for 30 seconds. Before, the episode 6 card lost its bar and started from the beginning, because
the server's watch history keeps one position per show and it now pointed at episode 5. Now the
episode 6 card still shows about 48 % and *Resume* starts at 11:13; episode 5 resumes at 0:30.

## Where the positions come from

| Server | What the TV uses |
|---|---|
| With the per-episode route (`GET /api/v1/continuity/episodes`, server #360) | The episode's own row; when the server has none for that episode (a position saved before it kept one per episode), the show's watch history if it is for that episode. A row saved without the episode's length (duration 0) takes the length from the watch history of the same episode. |
| Older server (the route answers 404 or "not found") | The show's watch history, exactly as before |
| Watch continuity off in the server settings | Nothing (both answers are empty), as before |

- **Continue watching** (the row and the hero) asks for all its shows in **one request**
  (`?mediaIds=1,2,3`, at most 100 shows per request; more are split). Each show's answer also
  fills the per-show answer, so the player opened from a card has the position at once.
- **The anime page** and **the player** ask for the show's episodes
  (`/api/v1/continuity/episodes/{mediaId}`).
- An older server's 404 is not an error for the viewer: no message, no retries, and the watch
  history is used. The TV remembers it (only an HTTP 404 or 405, not an error that just says
  "not found") for the server until the live connection drops and comes back (a proxy's 404
  while the server restarts or is updated doesn't stick) or the app restarts, so it doesn't ask
  again on every page, player or save. Other errors are not shown either; the watch history
  is used meanwhile.
- While the player is open, a saved position (every 15 s, pause) reads only the watch history
  again; the per-episode positions are marked out of date and read **once when the player
  closes** (the webOS home and the anime page stay mounted under the player, so before they
  were asked for on every save). **Closing the player asks for Continue watching once**: the
  player saves the position as it closes, so the refresh waits for that save to answer (at most
  10 s) and then reads them; before, the close and that save's answer each asked, about 1 s
  apart. A save that answers later, with the player closed, reads them at once. When the server
  says its AniList progress was updated (a few seconds after an episode ends) the watch history
  is read again but the positions are only marked out of date: the app's own saves already
  refresh them, and reading them there too was a third request after each close. They are read
  again after the connection comes back. The Continue watching answer counts as fresh for 30 s,
  like one anime's, so the home coming back doesn't ask again on its own.
- **When the player decides where to resume** and the episode's own positions are still on their
  way (asked for the first time), it waits for them up to **1.5 s** after playback is ready, then
  decides from the watch history alone (as with an older server). And when a stream start begins
  for a show whose positions aren't known yet (not opened from its page or Continue watching),
  they are asked for then, so they are there when the player and direct play (which starts at
  the resume point) open. One anime's positions count as fresh for 30 s, so the player opening
  right after uses that answer instead of asking again (a save, the server's events and a
  reconnection still mark them out of date at once). Before, a player opened first decided from the watch history and kept
  it: in profile 3's case episode 6 started at 0.
- Code: `src/api/hooks/continuity-refresh.ts` (what a save refreshes),
  `readEpisodeRoute` in `episode-progress-request.ts` (the older server, remembered),
  `episodePositionsWaitMs` in `resume-position.ts` and `usePrefetchEpisodePositionsForStart`;
  test `tests/episode-progress-requests.test.ts` (requests per save and per player close).

## The rules

| | Rule |
|---|---|
| **Watched** | Left at **90 %** or more, or marked `completed` by the server and left **at or near the start** (before the rewatch window below). A watched episode has **no progress bar** and plays **from the beginning**. |
| **Re-watched episode** | `completed` stays set when an episode is watched again. If that rewatch was left **inside the window** (from **10 s and 2 %** in, whichever is later, up to 90 %), it is not "watched": it shows its bar and *Resume* starts there, like any other episode. At 0 (or near it) it still shows as watched. |
| **Resume point** (player) | webOS: from **10 s** in, up to 90 %. Phones, Android TV and tvOS: from **2 %**, up to 90 %. Otherwise from the beginning. Unchanged. |
| **Continue watching bar** (webOS) | Shown exactly when playing the card resumes (the resume point above, at least 1 % wide), so the bar and *Resume* always agree. Unchanged. |
| **Anime page bar** (and Continue watching off webOS) | From **5 %** to 90 %. Unchanged. |
| **"N m left"** (hero) | From the same saved position. |

These keep the thresholds the TV already had; only the position they read changed, and a
re-watched episode left halfway now resumes (before, `completed` made it start over). The 90 %
matches the server's `completed` flag and the resume rules. Marking an episode watched in the
list (credits or 85 %, see [episode progress](episode-progress.md)) is separate and unchanged.

## Code and tests

- Rules: `src/features/player/domain/resume-position.ts` (`getSavedEpisodePosition`,
  `getWatchHistoryResumePosition`, `getWatchHistoryResumePercent`, `getSavedEpisodePercent`,
  `getSavedEpisodeMinutesLeft`; the existing functions keep their names and take the episode
  list as an optional last argument).
- Port: `useEpisodeProgress` and `useEpisodeProgressByMedia` in
  `src/features/player/application/ports.ts`; hooks `useEpisodePositions` and
  `useEpisodePositionsByMedia` (`application/use-episode-positions.ts`, exported by the player's
  root).
- Server requests: `src/features/player/infrastructure/episode-progress-api.ts`; the batches and
  the older-server check in `episode-progress-request.ts`.
- Used by `src/features/home/presentation/tv-library-screen.tsx` (row and hero),
  `src/features/anime-entry/presentation/tv-anime-entry-screen.tsx`, `src/features/player/presentation/player-screen.tsx`
  and `src/lib/player/web-playback-plan.web.ts` (webOS direct play and library files start at
  the resume point).
- Tests: `tests/episode-resume-positions.test.ts` (profile 3's case, the older server, the
  fallback, watched, a re-watched episode left halfway, the display rules, the batches and the 404 check);
  `tests/resume-position.test.ts` (the watch-history rules, unchanged).
