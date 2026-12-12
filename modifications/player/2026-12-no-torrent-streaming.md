# The TV no longer talks to the server's peer-to-peer torrent streaming (#112)

Date: 2026-12
Files: `app/(app)/(media)/player.tsx`, `app/(app)/(tabs)/(profile)/active-stream.tsx`, `src/api/hooks/torrentstream.hooks.ts`, `src/api/components/websocket-event-router.ts`, `src/atoms/anime-entry.atoms.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/features/torrentstream/player-next-stream.tsx`, `src/components/features/torrentstream/previous-batch.ts`, `src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`, `src/components/features/torrentstream/torrent-stream-view.tsx`, `src/components/features/torrentstream/torrent-stream-picker-sheet.tsx`, `src/components/features/torrentstream/use-playable-auto-release.ts`, `src/components/features/media/server-download-modal.tsx`, `src/components/features/media/anime-entry-view-utils.ts`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/hooks/use-anime-library-collection.ts`, `src/lib/player/direct-stream.ts`, `src/lib/player/types.ts`, `tests/no-torrentstream.test.ts`

## 2026-12 (no torrent streaming from peers)

Seanime Tenji could stream an episode two ways: through a debrid service, or with the server's
own torrent streaming (the server downloading the torrent from peers). Garceslab Anime parks the
second one on the server (its routes answer `501 feature_parked`), so the TV stops using it.

- **Player** (`app/(app)/(media)/player.tsx`): no torrent stream stop and drop when leaving, no
  preload of the next episode (and no read of the torrent streaming settings for it), no
  next-episode actions for torrent streams.
- **Stream controller** (`use-torrent-stream-controller.ts`, `player-next-stream.tsx`): streams
  start through debrid only; without a debrid service a start is refused with a message instead
  of trying torrent streaming. Its settings (enabled, resolution, auto-select, default source) are
  no longer read. The "previous batch" is gone: it was read through a torrent streaming route, and
  TorBox never used it. Torrent file lists come from debrid only. "torrent" mode is left only for
  the download modal's torrent client.
- **Screens** (`torrent-stream-view.tsx`, `torrent-stream-picker-sheet.tsx`,
  `anime-entry-torrent-stream-section.tsx`, `tv-anime-entry-screen.tsx`,
  `anime-entry-view-utils.ts`): no "Torrent / Debrid" switch and no "Reuse previous batch"
  option; the stream tab shows when debrid is set up.
- **Stopping** (`active-stream.tsx`, `direct-stream.ts`): only debrid streams are stopped on the
  server, also over HTTP with no websocket.
- `src/api/hooks/torrentstream.hooks.ts` and `previous-batch.ts` are removed; the generated
  endpoints and types are unchanged.
- Kept: "Include in library" of the torrent streaming settings
  (`use-anime-library-collection.ts`) still decides whether *Continue watching* opens the
  stream view, which plays through debrid.
- Tests in `tests/no-torrentstream.test.ts`; doc in `docs/features/streaming.md`.
