# A friendly card when the episode isn't found (#122)

Date: 2026-12
Files: `src/features/stream-start/domain/episode-not-found.ts`, `src/features/stream-start/presentation/tv-episode-not-found-card.tsx`, `src/features/stream-start/presentation/hooks/use-torrent-stream-controller.ts`, `src/features/player/infrastructure/session.ts`, `src/features/home/presentation/tv-library-screen.tsx`, `src/features/anime-entry/presentation/anime-entry-torrent-stream-section.tsx`, `app/(app)/_layout.tsx`, `src/features/stream-start/domain/stream-start.ts`, `src/features/stream-start/presentation/tv-continue-stream-starter.tsx`, `tests/episode-not-found.test.ts`, `tests/back-to-back-not-found.test.ts`

## 2026-12 (episode not found card)

- **Detection** (`episode-not-found.ts`): a start that fails because no release exists (a
  structured code if the server sends one, else its "no torrents found" text) or a release search
  for the episode that comes back empty. Other failures keep their messages.
- **Card** (`tv-episode-not-found-card.tsx`, TV only): centred, a sad face from the icon font,
  "Sorry, we couldn't find this episode", OK (focused; OK and Back give the focus back) and Try
  again (the same start, or the same search). The start's own card says "Couldn't find this
  episode". Plain ASCII, no service name.
- **Back to back** (GA Test of e2d1c84): a second episode pressed right after one that wasn't
  found failed at once with the first one's message, because the episode card's watcher read the
  error of its first render; it reads the live value now. A new start clears the earlier error
  and the card's retry, only the start that sent its request may open the card, and a server
  failure event before that request (the TV's release check) is an earlier start's and ignored.
- Tests in `tests/episode-not-found.test.ts` and `tests/back-to-back-not-found.test.ts`; doc in `docs/features/streaming.md` and
  `docs/features/stream-start-code.md`.
