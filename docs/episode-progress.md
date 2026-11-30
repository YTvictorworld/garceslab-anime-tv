# Episode progress: when an episode counts as watched

An episode is marked as watched (the profile's list progress becomes its number) when playback
crosses **85 %** of it (`COMPLETION_THRESHOLD` in `src/lib/player/use-continuity-sync.ts`). Below
that, leaving the player only saves the position to resume from ("Continue watching"); that is
by design.

## The "watched" save is retried until the server confirms it

The save is an `update-progress` request (`POST /api/v1/library/anime-entry/update-progress`),
sent as the profile that is watching. It goes through a small persisted queue
(`src/lib/player/completion-save-queue.ts`, wired in `completion-save.ts`):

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
- **Reconnecting** (the server reachable again) also sends what is queued.
- **One save per episode:** one episode of one profile on one server is one queue entry, and an
  entry has at most one request in flight, so leaving, backgrounding and a timed retry at the
  same time still send one request. (If a request times out on the TV but the server did save
  it, the retry sends the same progress again, which changes nothing.)
- **Given up:** when the server refuses the request itself (400, 404, 409, 422), after 30
  attempts in total, or after 7 days.
- **Offline** (no network, server unreachable or offline mode when the episode reaches 85 %):
  unchanged, the save goes to the app's offline mutation queue as before.

Tests: `tests/completion-save-queue.test.ts` (fake clock and fake server: backoff, failure then
success, exit-time and app-start sends, profile scope, offline, no duplicate requests).

## Marking an episode watched yourself

The 85 % rule stays the automatic one. These are explicit choices on the TV (webOS); nothing
is marked without one.

### "Next episode" before the end

Pressing **Next episode** (the button or CH+) while more than 90 s and 8 % of the episode are
left already asks first. When the episode is **not** marked yet (below 85 %, no save pending,
not in the list), the card in the bottom-right corner now offers:

- **Mark as watched and continue**: saves this episode as watched (the same retried save as at
  85 %), then plays the next one;
- **Continue without marking**: plays the next one, as before;
- **Cancel** (or Back): stays.

From 85 % on, or for an episode already marked, the plain "Play next" question is unchanged.

### Leaving near the end

Leaving the player with **Back**, **Stop** or the controls' exit button asks **"Mark episode N
as watched?"** in the same corner card when the episode is:

- between **70 % and 85 %**, or
- in its **ending**: the ED from AniSkip or the file's chapters (the times the Up next card
  uses) has started, when that ED is in the second half and at most 3 minutes before the end.

**Yes, mark as watched** saves it and leaves; **No** leaves without marking; **Keep watching**
(or Back) closes the question. It never shows for an episode already marked (save pending or
done, or the list progress already there), and not when a viewer session is ended by the server.

It is a profile setting: player settings (blue key) → **Ask to mark as watched**, on by
default. It follows the profile like the other player preferences (`tv.askMarkWatchedOnLeave`
in `GET/PATCH /api/v1/profiles/me/player-prefs`; the server keeps it from
garceslab-anime-server's matching change on).

### The eye on the anime page's episodes

Every main episode on the anime page (library, Torrents / debrid and online stream lists) has an
**eye** at the right end of its title line. It always shows the state: an **open eye** = watched
(the list progress is at or past the episode), a **slashed, dimmed eye** = not watched.

- **Right** from the episode moves to its eye; **OK** toggles it; **Left** or **Back** returns to
  the episode. Up / Down leave it for the row above or below. Right again goes on to the next
  episode. After a press, focus stays on the eye.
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

The eye reaches a little past the card's right edge, into the gap before the next card: the
focus engine only moves Right to something whose right edge is further right than the focused
(scaled-up) card's. The grid keeps four cards per row (`tv-watched-eye-layout.ts`).

<img src="images/mark-watched-eye-after.webp" alt="Episode list with an eye on every episode: open eyes on 1-4 (watched), slashed eyes on 5-8; the eye of episode 8 is focused" width="800"/>

<img src="images/mark-watched-eye-toast.webp" alt="After OK on the eye of episode 8 with progress 4: Marked 5-8 as watched" width="800"/>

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

Rules and texts: `src/lib/player/mark-watched.ts`; player wiring:
`src/components/features/player/hooks/use-mark-watched-prompt.ts` and
`src/components/tv/tv-mark-watched-card.tsx`; the eye: `src/components/tv/tv-watched-eye.tsx`;
the Continue watching drawer and the shared save: `src/components/tv/tv-episode-actions.tsx`.
Tests: `tests/mark-watched.test.ts` (thresholds, ending detection, already marked, the eye's
state, progress and toast text, D-pad moves between episodes and eyes with the focus engine's
ranking, OK tap vs hold, the synced setting).
