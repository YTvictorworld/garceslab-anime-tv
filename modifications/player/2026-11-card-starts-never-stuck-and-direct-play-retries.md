# Card starts never get stuck; direct play retried three times before the server

Date: 2026-11
Files: `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`, `src/components/features/torrentstream/player-next-stream.tsx`, `src/components/tv/tv-continue-start.ts`, `src/components/tv/tv-continue-stream-starter.tsx`, `src/components/tv/tv-library-screen.tsx`, `src/lib/player/stream-start.ts`, `src/lib/player/direct-play-starts.ts`, `src/lib/player/direct-play-policy.ts`, `src/lib/player/direct-play-mode.ts`, `src/lib/player/direct-play-session.ts`, `src/lib/player/direct-play-diagnostics.ts`, `src/lib/player/session.ts`, `src/lib/player/types.ts`, `app/(app)/(media)/player.tsx`, `tests/card-start-race.test.ts`, `tests/stream-start.test.ts`, `tests/tv-continue-start.test.ts`, `tests/direct-play-retry.test.ts`

## 2026-11 (card starts never hang; three direct-play retries)

Merge of `fix/card-start-stuck` on 2026-11-24 (merge `8198079`, no PR), right after profiles
phase 2.

- **Card starts no longer hang on "Selecting best torrent..."**
  (`src/components/features/torrentstream/use-torrent-stream-controller.ts`,
  `src/lib/player/stream-start.ts`, `src/components/tv/tv-continue-start.ts`,
  `tv-continue-stream-starter.tsx`, `anime-entry-torrent-stream-section.tsx`): the release
  check read a stale copy of the "cancelled" state when it answered at once, so the start was
  dropped while the card waited two minutes. Every stream start now gets an id, and the
  release check goes on only while its id is current. The start functions return started,
  resuming, picker or blocked with a reason; every early return is logged and the card fails
  at once with the reason. Before a card starts (anime page and Continue watching), whatever
  an earlier session left (a stuck "preparing", locks, a release check, status messages) is
  cleared unless this controller's own start is running. The card counts "preparing" only for
  a start begun after its press, so the 12 s "nothing started" rule catches dead starts; the
  120 s stall rule still covers real ones. A start that stops after the release check now
  fails the card instead of staying "preparing".
- **Three direct-play retries before the server** (`app/(app)/(media)/player.tsx`,
  `src/lib/player/direct-play-policy.ts`, `direct-play-starts.ts`, `direct-play-mode.ts`,
  `direct-play-session.ts`, `session.ts`, `player-next-stream.tsx`): a direct-play failure no
  longer sends the episode through the server at once. The TV asks the server for a fresh
  link to the same release and file and plays it directly again, up to three times, 2 s, 4 s
  and 8 s apart (longer while the CDN asks to back off), with "Retrying direct play (n/3)..."
  on the player; only then does the existing fallback through the server run. A retry
  restarts the stream as the same device, so it uses no extra viewing slot, and auto-select
  never runs again for it. Failures later in the episode retry at their position the same way
  (the count starts again after a minute of playback), then offer *Retry via server*. Errors
  that can't be fixed by a new link (a codec the TV can't play, a CDN that blocks reading)
  go to the server at once; subtitle failures and rate-limited header reads never retry or
  fall back: the video keeps playing direct.
- **Diagnostics** (`src/lib/player/direct-play-diagnostics.ts`): the direct-play panel shows the
  retry count and the failure's cause.
- Tests in `tests/card-start-race.test.ts`, `tests/stream-start.test.ts`,
  `tests/tv-continue-start.test.ts` and `tests/direct-play-retry.test.ts`; doc in
  `webos/README.md` (later `docs/direct-play.md` and `docs/home-and-schedule.md`).
