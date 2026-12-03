# Favourite button on the anime page and favourites in My Lists (profiles, phase 3)

Date: 2026-11
Files: `src/components/tv/tv-favourite-button.tsx`, `src/api/hooks/profiles_library.hooks.ts`, `src/components/tv/tv-anime-entry-screen.tsx`, `src/components/tv/tv-my-lists-screen.tsx`, `src/api/generated`

## 2026-11 (profiles, phase 3: favourites)

Merge of `feature/phase3` on 2026-11-24 (no PR), and a follow-up commit on `main` the same
day. The other phase 3 features (entry editor, custom lists, private AniList import) are on
the server and its web app.

- **Favourite pill** (`src/components/tv/tv-favourite-button.tsx`,
  `src/api/hooks/profiles_library.hooks.ts`, `src/components/tv/tv-anime-entry-screen.tsx`):
  with a profile, a pill next to *Add to list* / *Edit entry* adds or removes the anime from
  the profile's favourites. Hidden on servers without profiles.
- **Favourites in My Lists** (`src/components/tv/tv-my-lists-screen.tsx`): a *Favourites*
  pill after *All lists*, and a Favourites shelf first under *All lists*, when the profile has
  favourites. The title search applies to it; the list filters don't.
- **API types** for the phase 3 profile endpoints (`src/api/generated`).
- Doc in `webos/README.md`.
