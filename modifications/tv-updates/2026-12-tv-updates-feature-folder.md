# The TV update banner moves into its own feature folder (nothing changes for you) (#114)

Date: 2026-12
Files: `src/features/tv-updates/`, `src/composition/providers/tv-updates-provider.tsx`, `app/_layout.tsx`, `app/(app)/_layout.tsx`, `app/(app)/(tabs)/_layout.tsx`, `app/(app)/tv-update-changes.tsx`, `src/components/tv/tv-settings-screen.tsx`, `src/components/tv/tv-update-banner.tsx`, `src/components/tv/tv-update-changes-screen.tsx`, `src/api/hooks/tv-updates.hooks.ts`, `src/lib/tv-updates/tv-updates.ts`, `tests/tv-updates.test.ts`, `tests/tv-updates-data.test.ts`

## 2026-12 (tv-updates feature folder)

- **The banner and See what's new** move with `git mv` from `src/components/tv/` to
  `src/features/tv-updates/presentation/`. The banner and the host with the install
  confirmation are exported by `presentation/public.ts`; the app layouts and the thin
  `app/(app)/tv-update-changes.tsx` route import them from `@/features/tv-updates`.
- **The data hooks** (status query, install, skip this build, the shared install state) move
  with `git mv` from `src/api/hooks/tv-updates.hooks.ts` to the feature's
  `application/use-tv-updates.ts`. They keep the same React Query key, polling and refetch
  options, and now reach the server through the feature's port (`application/ports.ts`), read
  from its own context (`application/ports-context.ts`), which also says whether this build
  shows update UI and shows the "skip this build" message.
- **The pure rules** move with `git mv` from `src/lib/tv-updates/` to the feature's `domain/`.
- **The server implementation** (`infrastructure/tv-updates-api.ts`): the same three requests,
  and a server without the routes still counts as not configured.
- **The provider** (`src/composition/providers/tv-updates-provider.tsx`) puts it in the context
  for the connected server, with the app's messages and "only the LG webOS build";
  `app/_layout.tsx` mounts it.
- **Settings → Updates** stays in the Settings screen (it is built from Settings' own rows) and
  imports what it needs from `@/features/tv-updates`.
- Nothing changes for people using the app. Test `tests/tv-updates-data.test.ts`; docs
  `docs/features/tv-updates.md`, `docs/architecture/overview.md`, `src/composition/README.md`.
