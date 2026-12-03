# Profiles on the TV: "Who's watching?", PIN, creating, editing and switching profiles (profiles, phase 1)

Date: 2026-11
Files: `src/api/client/requests.ts`, `src/api/client/server-auth.ts`, `src/api/components/websocket-provider.tsx`, `src/api/components/server-data-wrapper.tsx`, `src/atoms/profile.atoms.ts`, `src/lib/profile/profile-session.ts`, `src/lib/profile/profile-errors.ts`, `src/lib/profile/use-profile-switch.ts`, `src/lib/profile/profile-edit.ts`, `src/lib/query-persistence.ts`, `src/lib/query-persistence-policy.ts`, `app/(out)/select-profile.tsx`, `app/(out)/set-server-url.tsx`, `src/api/hooks/profiles.hooks.ts`, `src/components/tv/tv-profile-picker.tsx`, `src/components/tv/tv-profile-editor.tsx`, `src/components/tv/tv-profile-switcher.tsx`, `src/components/tv/tv-on-screen-keyboard.tsx`, `src/lib/tv-keyboard.ts`, `src/components/tv/tv-nav-bar.tsx`, `src/components/tv/tv-settings-screen.tsx`, `src/components/tv/tv-confirm-drawer.tsx`, `src/api/generated`, `tests/profile-session.test.ts`, `tests/profile-edit.test.ts`, `tests/tv-keyboard.test.ts`, `tests/query-persistence-policy.test.ts`

## 2026-11 (profiles, phase 1: profiles on the TV)

Committed straight to `main` on 2026-11-23 (no PR); editing and switching profiles came with
the `feature/tv-ux-fixes` merge on 2026-11-24 (no PR).

- **Profile in every request** (`src/api/client/requests.ts`, `server-auth.ts`,
  `src/api/components/websocket-provider.tsx`, `src/atoms/profile.atoms.ts`,
  `src/lib/profile/profile-session.ts`): on a Garceslab Anime server with local profiles,
  requests carry `X-Seanime-Profile` and the websocket URL `?profile=` (it reconnects on a
  switch). The session token is kept in memory only, never in MMKV or localStorage.
- **Cache per profile** (`src/lib/query-persistence.ts`, `query-persistence-policy.ts`): the
  saved React Query cache (the instant start screen) is kept per profile and cleared when the
  profile changes.
- **Profile errors** (`src/lib/profile/profile-errors.ts`): `PROFILE_REQUIRED` or an invalid
  token ends the session and goes back to "Who's watching?" without a toast; `PLAYBACK_BUSY`
  and the PIN errors get readable messages.
- **"Who's watching?" on every cold launch** (`app/(out)/select-profile.tsx`,
  `src/components/tv/tv-profile-picker.tsx`, `src/api/hooks/profiles.hooks.ts`,
  `src/api/components/server-data-wrapper.tsx`): a row of large profile cards for the remote.
  A profile with a PIN opens a numeric keypad (the remote's number keys type too), with the
  wrong-PIN (403) and locked (429) messages; the keys and cards stay enabled so the remote
  never loses focus. A server that doesn't advertise `status.profiles` skips the screen.
- **"Create your profile"** on a server without profiles, and *Add profile*: a name typed on a
  new on-screen keyboard (`src/components/tv/tv-on-screen-keyboard.tsx`,
  `src/lib/tv-keyboard.ts`), an avatar from the server's catalog, an optional PIN and optional
  imports (a public AniList list by user name, or the AniList account the server used before
  profiles).
- **Editing and deleting** (`src/components/tv/tv-profile-editor.tsx`,
  `src/lib/profile/profile-edit.ts`): the focused profile shows an *Edit* button under it. After
  the profile's PIN, if it has one, it renames the profile, changes its avatar, adds, changes
  or removes its PIN, or deletes it (a confirmation with Cancel focused says it goes to the
  server's trash for 30 days). The confirm drawer now focuses Cancel on every route
  (`src/components/tv/tv-confirm-drawer.tsx`).
- **Switching profiles** (`src/components/tv/tv-profile-switcher.tsx`,
  `src/components/tv/tv-nav-bar.tsx`, `src/lib/profile/use-profile-switch.ts`): the nav bar
  ends with the profile's avatar, which opens a *Switch profile* drawer (other profiles, with
  their PIN, and *Manage profiles*); Settings shows the profile and has *Switch profile*
  (`src/components/tv/tv-settings-screen.tsx`).
- **API types** for profiles, avatars and profile sessions copied from the server's codegen
  (`src/api/generated`).
- Tests in `tests/profile-session.test.ts`, `tests/profile-edit.test.ts`,
  `tests/tv-keyboard.test.ts` and `tests/query-persistence-policy.test.ts`; doc in
  `webos/README.md` (later `docs/profiles.md`).
