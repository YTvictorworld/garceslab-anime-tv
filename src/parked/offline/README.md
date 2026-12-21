# Offline mode: parked only in part

Refactor step T-11 (decided on 2026-12-09; TV issue #104, server #137) parks offline mode. On
2026-12-20 only one part of it could be parked: the rest is something the **webOS TV uses
today**, and parking it would change what the TV does, which a refactor step must not do. This
README says what was parked, what stays and why.

## What was parked (deleted)

**The saved offline copies of anime pages** (`src/lib/offline/offline-entry-store.ts` and the
hooks around it in `use-offline.ts`: save, remove, toggle, list, refresh a saved page), with the
manga progress queued offline (manga is parked, `src/parked/manga`). No screen used the save
hooks any more; the only reader was the phone's anime page fallback
(`offline-entry-resolver.ts`), which now goes from the server's local catalog straight to the
page kept in the query cache. `contracts/index.ts` keeps the `OfflineCopies` interface.

The offline copies of **downloaded** anime went with downloads (`src/parked/downloads`).

## What stays in `src/lib/offline`, and why

| Part | Why it stays |
|---|---|
| The connection state (`useIsServerConnected`, `useServerConnectionState`, `src/lib/connection-state.ts`) | Not offline mode really: the TV's player, Settings, Schedule, Discover, the anime page and the launch parameters read it |
| **Switch to offline mode** (`manual-offline-mode.ts`, `useManualOfflineMode`) | The TV's "Connection is taking longer than expected" screen (`server-data-wrapper.tsx`) offers it, and the WebSocket and the request client honour it |
| The offline banner (`src/components/shared/offline-banner.tsx`) | Shown on the TV's Discover and anime page |
| The offline queue of list changes (`mutation-queue.ts`, `useOfflineProgressUpdate`, `useOfflineListEntryEdit`/`Delete`) | The TV queues progress and list edits made while disconnected (with their toast and the page updated at once); the phone's sync service (`sync-service.ts`) sends them |
| The server's local catalog (`server-local-store.ts`, `server-local-sync-service.ts`) | The TV's home "On the server" row, the anime page's On Server tab and its player read it (the phone fills it) |

## TODO to finish parking it

1. Decide, with the server's offline platform (server #137), what offline mode should be in the
   new architecture: probably a `src/features/offline/` that owns the queue and the local catalog
   behind ports, and keeps the connection state in `src/shared` or `src/platform`.
2. Then move the parts above there (the TV's behaviour unchanged) and park what is left.
3. Bring back saved copies only if they are wanted (`OfflineCopies`), with a screen to manage them.

## The old code

Git tag [`before-parking`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking), and the last commit that had it,
[`58a1702`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702):

- `src/lib/offline/offline-entry-store.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/offline-entry-store.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/offline-entry-store.ts))
- `src/lib/offline/use-offline.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/use-offline.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/use-offline.ts))
- `src/lib/offline/offline-entry-resolver.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/offline-entry-resolver.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/offline-entry-resolver.ts))
- `src/lib/offline/index.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/lib/offline/index.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/lib/offline/index.ts))
