# The profile screens move into their own feature folder (nothing changes for you) (#122)

Date: 2026-12
Files: `src/features/profiles/`, `src/composition/providers/profiles-provider.tsx`, `app/_layout.tsx`, `app/(out)/select-profile.tsx`, `src/components/tv/tv-profile-editor.tsx`, `src/components/tv/tv-profile-picker.tsx`, `src/components/tv/tv-profile-switcher.tsx`, `src/components/tv/tv-nav-bar.tsx`, `src/components/tv/tv-settings-screen.tsx`, `src/api/hooks/profiles.hooks.ts`, `src/lib/profile/profile-edit.ts`, `src/lib/profile/use-profile-switch.ts`, `tests/profile-edit.test.ts`, `tests/profiles-feature.test.ts`

## 2026-12 (profiles feature folder)

- **The screens** move with `git mv` into `src/features/profiles/presentation/`: "Who's
  watching?" (`select-profile-screen.tsx`, which the `app/(out)/select-profile.tsx` route now
  only imports), the picker, the profile editor and the nav bar's switcher (exported by
  `presentation/public.ts`).
- **Switching profile** (`use-profile-switch.ts`) moves into `application/`, and the profile
  requests and queries (`src/api/hooks/profiles.hooks.ts`) into `infrastructure/profiles-api.ts`.
  The screens reach them through the feature's port (`application/ports.ts`), read from its
  context; the queries keep the same cache keys and options.
- **The types** the screens use are the feature's own (`domain/profile.ts`, with the avatar URL
  helper); the server's generated types are checked against them in `infrastructure/`. The
  name and PIN rules of *Edit profile* move into `domain/`.
- **The provider** (`src/composition/providers/profiles-provider.tsx`, mounted by
  `app/_layout.tsx`) also connects the player: ending its kept stream when a profile is left
  and loading the entered profile's player preferences.
- Nothing changes for people using the app. Test `tests/profiles-feature.test.ts`; docs
  `docs/features/profiles.md`, `docs/architecture/overview.md`, `src/composition/README.md`.
