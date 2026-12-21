# Direct play's rules and diagnostics panel move into their own feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/direct-play/`, `src/lib/player/direct-play-policy.ts`, `src/lib/player/direct-play-startup.ts`, `src/lib/player/direct-play-diagnostics.ts`, `src/components/tv/tv-direct-play-diagnostics.tsx`, `src/lib/player/direct-play-mode.ts`, `src/lib/player/direct-play-session.ts`, `src/features/player/presentation/player-screen.tsx`, `tests/direct-play-*.test.ts`, `src/lib/player/mkv/`, `src/lib/player/direct-play-readers.ts`, `src/lib/player/direct-play-first-subtitles.ts`, `src/lib/webos/luna-range.ts`, `tests/mkv-*.test.ts`, `tests/direct-play-types.test.ts`, `src/lib/player/web-playback-plan.web.ts`, `src/composition/providers/direct-play-provider.tsx`, `app/_layout.tsx`

## 2026-12 (direct play feature folder, refactor step T-08 f)

- **Direct play becomes a feature**, `src/features/direct-play/`. Its pure rules move with
  `git mv` into `domain/`: retries and failure causes (`direct-play-policy.ts`), the start-up
  timings (`direct-play-startup.ts`) and what the diagnostics panel says
  (`direct-play-diagnostics.ts`). The panel (`tv-direct-play-diagnostics.tsx`) moves into
  `presentation/`, exported by `public.ts` for the player screen.
- **Still in `src/lib/player`:** the direct play session and readers, the server's direct stream,
  the webOS playback plan and the MKV reader: they and the player call each other, so they move
  once ports exist in both directions (listed in `docs/features/player-code.md`).
- Nothing changes for people using the app; the tests only change their import paths. Docs
  `docs/features/direct-play.md`, `docs/features/player-code.md`, `docs/architecture/overview.md`.

## 2026-12 (direct play, refactor step T-08 f, rest)

- **The MKV reader and the readers** (`src/lib/player/mkv/`, `direct-play-readers.ts`) move with
  `git mv` into `src/features/direct-play/domain/` (`mkv/`, `direct-play-readers.ts`), unchanged:
  every timing constant, the pacing and the read order stay as they were. Their own copies of the
  server's MKV metadata and the player's subtitle line (`domain/mkv/mkv-types.ts`) replace the
  imports of the generated types and the video player's contract; `tests/direct-play-types.test.ts`
  lets the typecheck check that both fit each other both ways. The session, the first-subtitles
  plan and the webOS relay (`src/lib/webos/luna-range.ts`) use them through `@/features/direct-play`.
- **Direct play's own source type** (`domain/direct-play-source.ts`): the session takes
  `DirectPlaySource`, the fields of the player's playback source it reads (id, link, anime and
  episode, retry, when the link came). The player's source fits it as it is, so the same object is
  passed (checked by `tests/direct-play-types.test.ts`).
- **The session** (`src/lib/player/direct-play-session.ts`) moves with `git mv` into
  `infrastructure/direct-play-session.ts`, unchanged apart from its imports: the player's webOS
  playback plan reaches it through direct play's port (`application/ports.ts`,
  `ports-context.ts`, `useDirectPlayPorts`), which `src/composition/providers/direct-play-provider.tsx`
  fills (mounted in `app/_layout.tsx`); the player's preferences reach it the other way through
  `DirectPlayDependencies` (read at the same point of the start as before). So direct play never
  imports the player, and the session no longer imports the player's `contracts/` by relative path.
