# Episode cards on the anime page start their stream on the card

Date: 2026-11
Files: `src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`, `src/components/features/torrentstream/torrent-stream-view.tsx`, `src/components/tv/tv-continue-stream-starter.tsx`, `src/components/tv/tv-episode-card.tsx`

## 2026-11 (episode cards start in place)

Committed straight to `main` on 2026-11-23 and 2026-11-24 (commits `cf7df5d` and `ed8a093`,
no PR).

- **Start on the card** (`src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`,
  `torrent-stream-view.tsx`, `src/components/tv/tv-continue-stream-starter.tsx`): like
  Continue watching (phase 0), OK on an episode in the anime page's Torrents tab shows the
  server's steps (searching, selecting, loading) on that card at once, with "Back to cancel".
  While it starts, OK on another episode only says "Episode N is already starting. Press Back
  to cancel it first."; a failure turns the card red with the reason. The start is followed by
  `TVStreamStartWatch`, split out of `TVContinueStreamStarter`, with the page's own stream
  controller, so its stream mode and auto-select toggles apply; there is no second start path.
- **Smaller spinner** (`src/components/tv/tv-episode-card.tsx`): the large spinner on a starting
  card covered most of the art and the status text; it now has a fixed 40 px (TV-scaled) size.
- Doc in `webos/README.md` (later `docs/home-and-schedule.md`). Later fixes to these starts are
  in "Card starts never get stuck; direct play retried three times".
