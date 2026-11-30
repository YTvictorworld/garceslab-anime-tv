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
