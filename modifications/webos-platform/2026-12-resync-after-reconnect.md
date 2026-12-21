# The TV refreshes what it missed after the server connection comes back (#122)

Date: 2026-12
Files: `src/lib/reconnect-resync.ts`, `src/api/components/use-resync-on-reconnect.ts`, `src/api/components/websocket-provider.tsx`, `src/api/components/websocket-event-router.ts`, `tests/reconnect-resync.test.ts`

## 2026-12 (re-sync after a reconnect, #121)

- **Re-sync** (new `src/lib/reconnect-resync.ts` and `src/api/components/use-resync-on-reconnect.ts`,
  mounted by `websocket-provider.tsx`): when the WebSocket opens again after it dropped, the
  server status, the library and Continue watching, the watch history, the anime page and its
  episodes, and the upcoming and missing episodes are refetched, since the events sent while it
  was down are lost.
- **Not too often** (`reconnect-resync.ts`): at most one re-sync every 15 s, so a flapping
  connection doesn't refresh everything on every retry (a reconnect held back by the gap gets
  one re-sync when it ends, so a second outage within 15 s isn't missed), and none for the reconnect the app
  makes itself when the server assigns a new client id (unless it took over 3 s).
- **Toasts** (`websocket-event-router.ts`): the server's toast texts never show a debrid
  service's name.
- Tests in `tests/reconnect-resync.test.ts`; doc in `webos/README.md` (Live connection).
