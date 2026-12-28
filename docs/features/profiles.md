# Profiles on the TV
<!-- summary: "Who's watching?", PINs, creating and editing profiles on the TV, the avatar switcher, per-profile player preferences, favourites -->

On a Garceslab Anime server with local profiles, the app asks **"Who's watching?"** on every
cold launch, after the server connection. A stock Seanime server doesn't advertise profiles,
and nothing changes there. How profiles work on the server:
[server docs/features/profiles.md](https://github.com/YTvictorworld/garceslab-anime-server/blob/main/docs/features/profiles.md).

<img src="../images/tv-whos-watching.webp" alt="Who's watching? on the TV" width="800"/>

## Choosing a profile

- OK on a profile without a PIN enters it. A profile with a PIN opens a numeric keypad; the
  remote's number keys type too. A wrong PIN clears the digits; after five, the server locks
  the profile for a few minutes and the keypad says how long.
- The session token is kept **in memory only**: switching to another app and back keeps the
  profile, closing the app forgets it. If the session ends (PIN changed, profile deleted), the
  app goes back to "Who's watching?".
- Cached screens (the instant start screen) are kept per profile.

## Creating a profile

**Add profile** (or "Create your profile" on a server without profiles): a name typed on the
on-screen keyboard, an avatar from the server's catalog, then an optional PIN and optional
imports (a public AniList list by user name, or the AniList account the server used before
profiles). The avatar grid ends with the licence line and the credits the CC BY 4.0 avatars
need.

<img src="../images/tv-create-profile.webp" alt="Choosing an avatar" width="800"/>

## Editing and deleting

The focused profile shows a small **Edit** button under it (press Down). It asks for the
profile's PIN first, if it has one, then lets you rename it, pick another avatar, add, change or
remove the PIN, and **Delete profile**: a confirmation (Cancel focused) explains that it goes to
the server's trash and can be restored from the web for 30 days.

<img src="../images/tv-edit-profile.webp" alt="Edit profile" width="800"/>

## Switching profiles

The nav bar ends with the **profile's avatar**. OK opens a *Switch profile* drawer with the
other profiles (OK enters one straight away, after its PIN if it has one) and *Manage profiles*,
which goes back to "Who's watching?". Settings also has **Switch profile**.

<img src="../images/tv-profile-switcher.webp" alt="The Switch profile drawer" width="800"/>

## What follows the profile

- The list, progress, Continue watching and watch history (kept on the server).
- **Player preferences** (`GET/PATCH /api/v1/profiles/me/player-prefs`, section `tv`): audio
  and subtitle languages, ignored subtitle labels, subtitles on/off and size, ASS rendering,
  autoplay, auto next episode, auto skip, seek steps, speed, *Skip filler and recaps* and the
  **time zone** (`timeZone`: an IANA name, or `""` for Automatic;
  [home-and-schedule.md](home-and-schedule.md#time-zone)). The time zone is saved in a request
  of its own, so a server too old to know it still saves the rest.
  **Shared with the web** (server #393): on a server that answers the `shared` section, four of
  them are kept once per profile for the TV and the web — subtitle languages, audio languages,
  *Skip filler and recaps* and the time zone. The TV reads them from `shared` (falling back to its
  own `tv` copy when one is missing) and saves their changes with `PATCH {"shared": {...}}`; the
  rest stays in `tv`. A subtitle language changed in the web player shows on the TV the next time
  the profile is entered (and the other way round). An older server, without `shared`, keeps all
  of them in `tv` as before. The server leaves `shared` out while a profile has no shared value;
  the TV then writes the four in `tv`, and the server copies a `tv` write into the shared values.
  Entering a profile replaces the TV's values; changes are saved about 1.5 s after the last
  one, only to the profile in use. Device settings (video output, external player, per-file
  delays, stats) stay on the TV. A profile seen for the first time takes this TV's current
  values (the defaults on a new TV: Spanish subtitles first, then English). A profile still
  saved with the old default subtitle languages (`eng, en, english`) is moved to the new
  default once, the first time it is entered on a TV with this version, and saved back to the
  server; other values are never changed. Details in [subtitles.md](subtitles.md).
- **Favourites:** the *Favourite* pill on the anime page; *Add to list* / *Edit entry* save to
  the profile's list.

## Code and tests

The profiles feature, `src/features/profiles/` (refactor step T-07):

- `presentation/`: "Who's watching?" and "Create your profile" (`select-profile-screen.tsx`,
  the screen of the `app/(out)/select-profile.tsx` route), the picker, PIN pad and avatar grid
  (`tv-profile-picker.tsx`), *Edit profile* (`tv-profile-editor.tsx`) and the nav bar's
  switcher (`tv-profile-switcher.tsx`, exported by `presentation/public.ts`).
- `application/`: entering, leaving and changing profile (`use-profile-switch.ts`, used by
  Settings through the root) and the port (`ports.ts`), read from the feature's context
  (`ports-context.ts`).
- `infrastructure/profiles-api.ts`: the profile requests and the profile list, avatar and
  status queries, with the same cache keys and options as before.
- `domain/`: the feature's own types and the avatar URL (`profile.ts`), and the name and PIN
  rules of *Edit profile* (`profile-edit.ts`).
- `src/composition/providers/profiles-provider.tsx` plugs it into the server and into the
  player (ending the kept stream, loading the profile's player preferences).

Still in `src/lib/profile/`, on purpose: the session itself (`profile-session.ts`) and the
profile error messages (`profile-errors.ts`), which the API client uses for every request (a
feature can't be imported by `src/api` without an import cycle), and the Profile tab's labels
(`profile-info.ts`, moves with Settings in T-10). `src/features/player/domain/player-prefs-sync.ts` is the
player's.

Tests: `tests/profile-session.test.ts`, `tests/profile-edit.test.ts`,
`tests/profiles-feature.test.ts`, `tests/player-prefs-sync.test.ts`.
