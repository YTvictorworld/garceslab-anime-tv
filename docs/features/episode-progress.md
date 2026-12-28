# Episode progress: when an episode counts as watched
<!-- summary: When an episode counts as watched (at its ending credits or 85 %, whichever comes first; never when leaving earlier), how a failed "watched" save is retried (while watching, when leaving the player, on the next start), and marking episodes watched yourself: the eye in the player's controls and on episode rows, "Mark as watched and continue", hold OK on Continue watching cards -->

An episode is marked as watched (the profile's list progress becomes its number) when playback
reaches **the start of its ending credits or 85 % of its runtime, whichever comes first**.

- **Credits:** the start of the ED, from the file's chapters (Ending, ED, Outro, Credits, ...) or
  AniSkip, the same times the Up next card and "Skip outro" use. One Piece has a preview after
  its credits, so the credits start counts, not the end of the file. A long ending that starts
  at 78 % marks the episode there, before 85 %.
- An "ending" that starts before **70 %** of the runtime is not trusted (a recap or eyecatch
  chapter, or AniSkip times for another cut of the episode), and neither is one at or past the
  file's end. Then, or without any ending, **85 %** alone applies.
- **85 %** (position / duration) always applies too: an episode whose credits start at 92 %
  is marked at 85 %.
- **Leaving before both points never marks the episode**: Back, Stop, the controls' exit
  button, Home or closing the app only save the position to resume from ("Continue watching").
  No question is asked. To mark an episode earlier, use the eye (in the player's controls or on
  the anime page) or "Mark as watched and continue".

Rules: `completionPoint`, `hasReachedCompletion` and `autoCompletionDue` in
`src/features/player/domain/mark-watched.ts`; the save: `src/features/player/application/use-continuity-sync.ts`. The debug
log says which point fired: `Episode completed (credits reached at 1100 s (78%))` or
`Episode completed (85% reached at 1204 s)`.

## The "watched" save is retried until the server confirms it

The save is an `update-progress` request (`POST /api/v1/library/anime-entry/update-progress`),
sent as the profile that is watching. It goes through a small persisted queue
(`src/features/player/domain/completion-save-queue.ts`, wired in `completion-save.ts`):

- **"Saved" only after the server answers OK.** The player's state (`completionState` from
  `useContinuitySync`: `idle`, `pending`, `saved`, `failed`) becomes `saved` only then.
- **Retries while watching:** a failed request (server error, timeout, network error) is sent
  again after 2 s, 5 s, 15 s, 30 s and then every 60 s, up to 8 retries per app run.
- **Retries when leaving:** Back, Stop, the next episode, leaving the player and the app going
  to the background send a save that is waiting for its retry right away.
- **Retries on the next start:** the queue is saved on the device (MMKV
  `garceslab-completion-saves`). On the next start it is sent when the server is reachable and
  **the same profile** is selected on **the same server**; a save is never sent as another
  profile. Before sending a save from an earlier run, the app reads the anime's list entry and
  drops the save if the progress is already at or past that episode (watched since, maybe on
  another device), so it can't move the progress back.
- **A rewatch never moves the progress back.** The automatic save (credits or 85 %) reads the
  anime's list entry before **every** send, retries included, and is dropped when the list
  progress is already at or past the episode (rewatching episode 5 of a list at 9 leaves it at
  9). If the list can't be read (even when the server refuses that read), the automatic save is not
  sent blind and not given up: it waits for its next retry. Your own mark ("Mark as watched and continue") is sent as it is; it also turns an
  automatic save of the same episode still in the queue into yours. Offline, the automatic save
  is skipped when the list the episode opened with already has it; otherwise it waits in this
  queue (not the offline mutation queue) and reads the list when the server is back. A save
  stored by an older version of the app has no automatic/explicit flag and counts as automatic.
- **Reconnecting** (the server reachable again) also sends what is queued.
- **One save per episode:** one episode of one profile on one server is one queue entry, and an
  entry has at most one request in flight, so leaving, backgrounding and a timed retry at the
  same time still send one request. (If a request times out on the TV but the server did save
  it, the retry sends the same progress again, which changes nothing.)
- **Given up:** when the server refuses the request itself (400, 404, 409, 422), after 30
  attempts in total, or after 7 days.
- **Offline** (no network, server unreachable or offline mode when the episode reaches the credits or 85 %):
  unchanged, the save goes to the app's offline mutation queue as before.

Tests: `tests/completion-save-queue.test.ts` (fake clock and fake server: backoff, failure then
success, exit-time and app-start sends, profile scope, offline, no duplicate requests, a rewatch
that never lowers the list progress, the list checked again before each retry).

## Marking an episode watched yourself

The credits-or-85 % rule above is the automatic one. These are explicit choices on the TV (webOS);
nothing is marked without one.

### The eye in the player's controls

The player's controls have an **eye** in the row of round buttons, right after **Audio &
subtitles**, for episodes the list tracks. It shows the playing episode's state like the eye on
the anime page: an **open eye** on a purple fill = watched (the list progress is at or past the
episode), a **slashed eye** = not watched. It changes at once after a press, and when the
episode reaches its credits or 85 % and saves itself.

<img src="../images/mark-watched-player-eye.webp" alt="Player controls on a made-up episode: Episodes, Audio & subtitles, the focused eye labelled Mark as watched, Rewind, Play, Forward, Next episode and Settings" width="800"/>

<img src="../images/mark-watched-player-eye-watched-unfocused.webp" alt="The same controls after OK on the eye: the eye is open on a purple fill (watched) and focus has moved to Audio and subtitles" width="800"/>

- **Left / Right** reach it like the other buttons (same white focus ring and name under it:
  "Mark as watched" / "Mark as unwatched"). **OK** toggles it and focus stays on it; the
  controls hide on their usual timer. With the Magic Remote pointer: hover and click.
  Audio Guidance reads "Episode 7 is not watched. Mark as watched".
- **Mark as watched** saves progress = N, **mark as unwatched** saves N − 1, with the same
  toasts as on the anime page ("Marked 5–8 as watched", "Episode 7 and later marked unwatched
  (progress 6)"). The same save as the anime page's eye: if it fails, the server's error shows
  and the eye goes back.
- **The automatic save respects the eye.** Marked with the eye: reaching the credits or 85 %
  doesn't save a second time. Unmarked with the eye (before or after those points): neither
  marks it again during this playback, also after a direct-play retry of the same episode
  (a fresh link). Unmarking while the automatic save is still being sent or
  retried drops it from the queue first, so the lower progress reaches the server last.
- **Hidden** for specials and NCs (not counted in progress), sources without an AniList id or
  episode number, offline playback without the list, and when the server enforces profiles and
  none is selected: the same episodes the anime page's eye covers.
- Only on webOS / Tizen (the YouTube TV-style controls). No polling: it starts from the list
  progress the player already has and follows its own saves; within one anime, the next
  episode starts from what the player saved.

### "Next episode" before the credits and 85 %

Pressing **Next episode** (the button or CH+) while more than 90 s and 8 % of the episode are
left already asks first. When the episode is **not** marked yet (before both its credits and
85 %; no save pending; not watched in the list, also not with the
player's eye), the card in the bottom-right corner offers:

- **Mark as watched and continue**: saves this episode as watched (the same retried save as at
  the credits or 85 %), then plays the next one;
- **Continue without marking**: plays the next one, as before. **The card opens on this
  button**, so a quick OK (or the end of the press that opened the card) never marks anything
  by accident;
- **Cancel** (or Back): stays.

From the credits or 85 % on, or for an episode already marked, the plain "Play next" question is
unchanged.

### No question when leaving

Earlier builds of this change asked "Mark episode N as watched?" when leaving between 70 % and
85 %, behind an "Ask to mark as watched" player setting. Both are gone: leaving before the
credits and 85 % just leaves, unmarked. (The server's `askMarkWatchedOnLeave` player preference is no
longer read or written by the TV.)

### The eye on the anime page's episodes

Every main episode on the anime page (library, Torrents / debrid and online stream lists) has an
**eye** at the right end of its title line. It always shows the state: an **open eye** = watched
(the list progress is at or past the episode), a **slashed, dimmed eye** = not watched.

- The eye sits under the episode's art, so **Down** from the episode moves to its eye; **OK**
  toggles it; **Up** or **Back** returns to the episode. **Down** from the eye goes on to the
  next row (or the next section after the last row), like Down from the episode did.
  **Left / Right** on an eye move to the neighbouring episodes' eyes in the row and stop at its
  ends. Left / Right on the episodes move between episodes and never stop on an eye. After a
  press, focus stays on the eye.
- With the Magic Remote pointer the eye is a normal button: hover and click.
- OK on the episode itself plays it, exactly as before.
- **Mark as watched** saves progress = N, **mark as unwatched** saves N − 1. There is no
  confirmation. List progress is a count, so when a press changes more than that one episode a
  short toast says so: "Marked 1–7 as watched" (progress was 0), or "Episode 7 and later marked
  unwatched (progress 6)" (progress was past 7). The eye and the Completed badges change at
  once; the server's answer refetches the entry.
- Specials and NCs have no eye. Unmarking an episode of a completed anime puts it back to
  Watching. Offline, the save goes to the offline queue.
- Audio Guidance reads "Mark episode 7 as watched" / "Mark episode 7 as unwatched".

On webOS the focus engine treats the eye as its card's satellite (`registerFocusSatellite` in
`src/lib/webos/spatial-navigation.ts`): only Down from that card reaches it, Up returns, Left /
Right look only at other eyes, and nothing else lands on it. Its button reaches a little past
the card's right edge (a bigger pointer target) without overlapping the next card; the grid keeps
four cards per row (`tv-watched-eye-layout.ts`).

<img src="../images/mark-watched-eye-after.webp" alt="Episode list with an eye on every episode: open eyes on 1-4 (watched), slashed eyes on 5-8; the eye of episode 8 is focused" width="800"/>

<img src="../images/mark-watched-eye-toast.webp" alt="After OK on the eye of episode 8 with progress 4: Marked 5-8 as watched" width="800"/>

### On a Continue watching card

A Continue watching row moves between cards with Left / Right, so an extra button there would
get in the way. There, **hold OK** on a card and let go (with the Magic Remote pointer: a long
click of the wheel; or press the **yellow** key) to open a small drawer with **Mark as
watched** and **Cancel**. No eye badge: a card to continue is never watched, so it would always
show the same thing.

Cards are buttons, which the browser presses as soon as OK goes down (and again on every repeat
while it is held). On a Continue watching card the app takes OK itself and decides when it is
released: a tap plays the episode as before, a hold (the key repeated) opens the drawer and
plays nothing. The drawer opens on release, so the release can't press its first button.

Rules and texts: `src/features/player/domain/mark-watched.ts`; player wiring:
`src/features/player/presentation/hooks/use-player-watched-eye.ts` (the player's eye),
`use-mark-watched-prompt.ts` and `src/features/player/presentation/tv-mark-watched-card.tsx` (the next-episode
card), the eye button in `src/features/player/presentation/tv-player-controls.tsx`; the anime page's eye:
`src/components/tv/tv-watched-eye.tsx`; the Continue watching drawer and the shared save:
`src/components/tv/tv-episode-actions.tsx`.
Tests: `tests/mark-watched.test.ts` (credits or 85 %, whichever comes first, and the ending's
safeguards; leaving at 79 % before both sends no `update-progress`; passing 85 % then leaving
30 s before the credits is already marked; each point sends exactly one; already
marked, the card's default focus, the player eye's state, toggles, rollback, hidden cases and
its interplay with the automatic save and the card, the anime page eye's state, progress and
toast text, D-pad moves between episodes and eyes with the focus engine's own rules (card Down → eye,
eye Up → card, eye Down → next row or section, card Left / Right → neighbouring cards only), OK tap vs
hold) and `tests/completion-save-queue.test.ts` (dropping a queued or in-flight save on unmark).
