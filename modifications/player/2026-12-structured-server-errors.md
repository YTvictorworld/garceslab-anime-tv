# Clear messages from the server's error codes, and no pointless retries (#122)

Date: 2026-12
Files: `src/api/hooks/debrid.hooks.ts`, `tests/file-list-error-toast.test.ts`, `src/lib/server-errors.ts`, `src/api/client/requests.ts`, `src/api/hooks/debrid.hooks.ts`, `src/components/features/torrentstream/file-chooser-state.ts`, `src/components/features/torrentstream/use-torrent-stream-controller.ts`, `src/components/features/torrentstream/anime-entry-torrent-stream-section.tsx`, `src/components/tv/tv-torrent-stream-picker-drawer.tsx`, `src/lib/player/stream-start.ts`, `src/lib/player/session.ts`, `app/(app)/(media)/player.tsx`, `tests/server-errors.test.ts`, `tests/file-chooser-state.test.ts`

## 2026-12 (structured server errors)

- **Error model** (new `src/lib/server-errors.ts`, `src/api/client/requests.ts`): a failed
  request's error carries the server's `errorCode`, `retryable` and `details` (server #14); the
  code falls back to the prefix of older texts. Texts shown to the viewer never name the debrid
  service.
- **File chooser** (new `file-chooser-state.ts`, `tv-torrent-stream-picker-drawer.tsx`, the
  controller): instead of "No files found inside this release" for every case, it shows why:
  FILE_LIST_PENDING with the server's text and *Play anyway* / *Auto-select* when the release can
  start without a file, "No video files found in this release yet." for an empty list (neutral,
  since a server from before #151 also answers an empty list when the files aren't known yet), other codes with
  their text and *Retry* only when retryable (server #151, TV #19).
- **Retry** (`tv-torrent-stream-picker-drawer.tsx`, `fileChooserRetry`, `fileChooserRetryButton`,
  `fileChooserRetryPress`): with a spinner and "Retrying…" while the file list is asked for again;
  it stays focusable (`aria-busy`, not disabled, so webOS keeps the remote's focus) and ignores presses.
- **Toasts** (`debrid.hooks.ts`): the file list's error toast is muted only on the TV, whose file
  chooser shows the problem; the phone's picker sheet keeps the toast.
- **Retries** (`stream-start.ts`, `player.tsx`): a direct-play retry whose start the server
  refused with `retryable: false` is not sent through the server as well. Only that start's own
  failure counts (the failure carries its start id), so another start's refusal can't block the
  fallback.
- Tests in `tests/server-errors.test.ts` and `tests/file-chooser-state.test.ts`; doc in
  `docs/features/streaming.md`.
