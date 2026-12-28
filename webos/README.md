# Seanime Tenji for LG webOS

> This is the **full technical reference** for the webOS build. For a shorter, feature-by-feature
> overview start with the [docs folder](../docs/README.md) (profiles, direct play, episode tags,
> remote and search, building and installing).

LG TVs can't run Android apps, so the webOS build is the TV interface rendered with
React Native Web and packaged as a webOS web app (`.ipk`). It uses the same screens as
Android TV and tvOS. The remote works the same way, with D-pad focus, Back, OK and the
media keys; the Magic Remote pointer also works.

**Status: experimental.** It runs on an LG C3 (webOS 23). Other models and webOS versions
haven't been tried yet, and some features are still unchecked on a TV (see
[Not yet verified on a TV](#not-yet-verified-on-a-tv)).

## Requirements

- **webOS 6.0 (2021 models) or newer.** webOS 22 or newer is recommended. webOS 6
  (Chromium 79) lacks CSS flexbox `gap` (Chromium 84), which the app uses for most of
  its spacing, so on webOS 6 many screens are visibly cramped: icons touch their labels,
  stacked text and fields have no space between them, and cards and the hero's buttons
  sit against each other. Everything still works; it just looks unfinished there.
- **A server password is optional.** A packaged webOS app runs from `file://`, and a
  Seanime server without a password refuses the app's own WebSocket (`Origin: null`). The
  IPK therefore brings a small JS service that opens that connection for the app; see
  [Live connection](#live-connection). If the service is missing from an install, the app
  says so and asks for a password instead. With a password set, Tenji authenticates every
  request. Set one in the server settings or in `config.toml`:

  ```toml
  [server]
  password = "your password"
  ```

  Restart the server afterwards. If a server without a password still turns the app's
  requests away (`403 this action requires either a server password or a trusted local
  origin`), the app says so instead of staying on "Connecting".
- **The server reachable from the TV.** It has to listen on the network (`host = '0.0.0.0'`,
  not `127.0.0.1`), and the computer's firewall has to let its port (43211 by default)
  in. On Windows, a network set to *Public* blocks it unless Seanime has an inbound rule.

## Installing

Build the package from the repository root:

```bash
npm install
npm run build:webos
```

This writes `dist/webos/app.seanime.tenji_<version>_all.ipk`. Install it in any of these
ways:

- **Developer Mode:** install LG's *Developer Mode* app on the TV, then use
  [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-installation)
  (`npm install -g @webos-tools/cli`):
  ```bash
  ares-setup-device                      # add the TV once
  ares-install --device tv dist/webos/app.seanime.tenji_*.ipk
  ares-launch --device tv app.seanime.tenji
  ```
- **[webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop):** a desktop
  app that installs `.ipk` files on a TV in Developer Mode.
- **[Homebrew Channel](https://www.webosbrew.org/)** (rooted TVs): install the `.ipk`
  from its settings.

**Side-by-side test build.** To try a build without replacing the app you use every day,
package it under another app id (`WEBOS_APP_ID`, `WEBOS_APP_TITLE`); it installs as a second
app with its own tile, its own saved server and profile, and its own relay service
(`<id>.service`). Use the fixed test identity **GA Test**, which CI also builds for PRs labelled
`needs-tv-test` (`docs/development/testing-on-tv.md`, "The GA Test app"):

```bash
WEBOS_APP_ID=app.garceslab.anime.test WEBOS_APP_TITLE="GA Test" npm run build:webos
ares-install --device tv dist/webos/app.garceslab.anime.test_*.ipk
ares-launch --device tv app.garceslab.anime.test
ares-install --device tv --remove app.garceslab.anime.test   # when done
```

Without `WEBOS_APP_ID` the build is the usual `app.seanime.tenji`. Don't reuse a default
export with `--skip-export` for a custom id (the app learns its id at export time). GA Test
shows a **TEST ENVIRONMENT** tag at the top right of every screen; no other id does
(`docs/development/testing-on-tv.md`, "The TEST ENVIRONMENT tag").

`dist/webos/app` is the unpacked app and `dist/webos/service` its JS service, if you'd rather
package them with `ares-package dist/webos/app dist/webos/service`. Every way of installing
above installs the service with the app.

The launcher shows the app on a `#5b3df5` tile (`iconColor`) with a short description, and
the TV shows `splash.png` while the app loads. The build checks that every image named in
`appinfo.json` exists and has the size LG asks for (icon 80×80, large icon 130×130, splash
1920×1080).

**Audio Guidance.** `appinfo.json` turns on `supportsAudioGuidance`, so the TV's
Audio Guidance (Settings › Accessibility) reads the focused button, card or tab from its
ARIA label. React Native Web turns `accessibilityLabel` and `accessibilityRole` into those,
so give every new focusable an `accessibilityLabel`, especially icon-only ones. Text drawn
with an icon font would otherwise be read as part of the name. The labels have been checked
in desktop Chromium, not yet with the TV's speech.

## Start screen

Tenji opens on the Anime tab. On webOS it shows what to watch next and what is popular
before the library lists:

- **The hero** (the large slides at the top) starts with the shows to continue watching,
  as on Android TV, then shows the anime trending on AniList right now ("#3 trending on
  AniList"), until it has 8 slides. With nothing to continue, trending fills it; with 8
  or more shows to continue, it is all continue watching. Trending shows already in
  continue watching or in *Currently watching* are left out, and only those with a banner
  image become slides. When trending arrives after the slides to continue (or a refresh
  reorders them), the hero stays on the slide it is showing.
- **A "Trending now" row** sits right after *Currently watching* (or first, without
  that row). Its cards open the show, as on Discover.
- With an empty library, the trending slides and row are shown instead of "Your anime
  library is empty".
- **Continue watching plays.** OK on a card in the *Continue watching* row, or on a
  continue slide's *Play*/*Resume* button, starts that episode without leaving the
  start screen. For a torrent or debrid stream the card (and the slide's button) shows
  the steps as they come, in generic words ("Searching for a release…", "Downloading… 45%",
  "Preparing…", see [docs/features/streaming.md](../docs/features/streaming.md)) with *Back to cancel*, and the player opens when the stream is
  ready; Back from the player comes back here. The start is the show page's own: the
  same press as in its episode list, so auto-select, a stream
  the player left running, the TV's audio checks and resume positions all apply. While
  one card is starting, other cards don't start anything. Back cancels the start and
  ends the server's stream. If it fails (no release, a server error, no news from the
  server for 2 minutes, nothing started within 12 seconds), the card shows why for 15
  seconds; a start that can't begin at all (no live connection, an episode without an
  AniDB mapping) fails at once with its reason. Each start first clears what an earlier
  one left (a stuck "preparing", an old status message), so it can't block the new
  start or show on its card; OK on it then opens the
  show to pick the episode or release by hand. With auto-select off, the show opens
  on its release list. Library files still open the show and start
  there. To open the show without playing, use the slide's *View details* button or
  its card in the *Currently watching* row.
- **Progress bars on continue cards** (and the slide's *Resume* button and "Nm left")
  follow the same rule as resuming: the episode's own saved position (the server's watch
  history when the server is older, see [episode resume](../docs/features/episode-resume.md)),
  from 10 seconds in up to 90 % (phones and Android TV keep 2 % to 90 %); a watched episode
  (completed, or 90 % or more) has no bar and starts over. Before
  10 seconds the episode starts over and the card shows no bar. Resuming lands on the keyframe at or
  before the saved position: the TV's player can only start decoding there, so with
  these streams it can be a few seconds early, and a position under ~4 s restarts at 0:00.
- **Next episodes.** A show in *Currently watching* that is still airing and whose
  AniList progress is its last aired episode gets an *Upcoming* card at the end of
  *Continue watching*: "Next: Episode 8", when it airs in your time zone and a
  countdown ("Mon, Nov 30, 9:30 AM (in 6 days)"), soonest first. OK opens the show.
  When the airing time passes, the card turns into a *New episode* card that plays the
  episode like the cards before it, and the library is reloaded so the server's own
  continue-watching entry replaces it once its AniList data has the episode. A debrid
  or torrent release may take a while to appear after the episode airs; until then
  the show's page says the episode isn't available to stream yet, or auto-select finds
  nothing. The times come from AniList's `nextAiringEpisode`, which the library already
  has. (The phone schedule screen isn't part of the TV app, so the cards are here.)
  The times use the app's **Settings → General → Time zone**: *Automatic* is the TV's
  zone (Settings › General › Time & Date on the TV, which only offers its country's
  zones), shown with its offset so a wrong one is visible; any zone can be picked
  instead, per profile ([docs/features/home-and-schedule.md](../docs/features/home-and-schedule.md#time-zone)).
  The build option `EXPO_PUBLIC_TV_TIME_ZONE` still sets what *Automatic* uses.

Trending is the same AniList query as Discover's first row (fetched through the server),
so the two screens share one result. If AniList fails, the start screen just leaves the
trending slides and row out, without an error message on every launch. Android TV and
tvOS keep their start screen as it was.

**Opening Tenji to a show (launch parameters).** Tenji reads the parameters it is
launched with, at start and when it is launched again while running (LG's `webOSLaunch` /
`webOSRelaunch` events, and `launchParams` for the first launch). Once the server has
answered (not while Tenji is still connecting) it opens what they ask for:

| Parameters | Opens |
| --- | --- |
| `{"mediaId": 21}` | the show with that AniList id |
| `{"screen": "home"}` | the start screen |
| `{"screen": "discover"}` | Discover |

```bash
ares-launch --device tv app.seanime.tenji -p '{"mediaId":21}'
```

Anything that can launch a webOS app with parameters (the Application Manager's `launch`
call, home automation hubs) can do the same. They never start playback, and while the
player is open they are ignored so it isn't interrupted. Launching from the app's tile
(no parameters) leaves Tenji where it was. A request waits for the server at most 45
seconds, and is dropped if the server address changes in the meantime, so a show doesn't
open long after it was asked for. `"screen"` closes a show or list open above the tabs,
or switches tabs when none is.

**Why not the TV's home screen.** According to LG's developer documentation and LG staff
on its developer forum, the cards LG shows above an app's tile on the home screen (the
*Preview Area*), LG's home search and content recommendations are only for LG's contracted
content partners, and toasts and alerts only for system apps. Tenji doesn't try them, so
trending and continue-watching shows are on its own start screen instead. This has not been
tested on the C3 (see Not yet verified).

## Profiles (Garceslab Anime)

On a Garceslab Anime server with local profiles (`/api/v1/status` has a `profiles` block),
the app asks **"Who's watching?"** on every cold launch, after the server connection:

- A row of large profile cards. OK on a profile without a PIN enters it; a profile with a
  PIN opens a numeric keypad (the remote's number keys type too). A wrong PIN (403) says
  so and clears the digits; after five the server locks the profile for a few minutes
  (429), and the keypad says how long. *Add profile* creates another one.
- **Edit profile** (the TV's stand-in for the web's hover): the focused profile shows a small
  *Edit* button under it, reached with Down. It asks for the profile's PIN first, if it has
  one, then lets you rename it (on-screen keyboard), pick another avatar, add, change or
  remove the PIN, and *Delete profile*: a confirmation (Cancel focused) says it goes to the
  server's trash and can be restored from the web for 30 days. The server only takes these
  with a profile session, so the TV opens one for the edited profile (`POST
  /api/v1/profiles/{id}/select`, with its PIN), sends its token with `PATCH
  /api/v1/profiles/{id}`, `PUT .../pin` and `DELETE /api/v1/profiles/{id}`, opens a new one
  after a PIN change (which closes the profile's sessions) and logs out when you leave.
- A server without profiles yet shows **"Create your profile"**: a name typed on the
  on-screen keyboard, an avatar from the server's catalog (`GET /api/v1/avatars`, images
  from `/profile-avatars/<file>`), then an optional PIN and two optional imports: a public
  AniList list by user name, and the list of the AniList account the server used before
  profiles.
- The profile's session token is kept **in memory only** (never in localStorage): coming
  back to the app from another one keeps the profile, closing it forgets it. When the
  session expires or the server answers `PROFILE_REQUIRED` (the PIN changed, the profile
  was deleted), the app goes back to the picker.
- Requests carry `X-Seanime-Profile`, the live connection `?profile=`. Saved responses
  (the instant start screen) are kept per profile; entering another profile clears them.
- The nav bar ends with the **profile's avatar**: OK opens a *Switch profile* drawer with the
  other profiles (OK enters one straight away, after its PIN on a keypad in the drawer) and
  *Manage profiles*, which leaves for "Who's watching?". Back leaves the keypad, then closes
  the drawer. Settings keeps its gear and its **Switch profile** too. `PLAYBACK_BUSY`
  (another profile is playing) shows "Another playback is in progress".
- The anime page has a **Favourite** pill next to *Add to list* / *Edit entry*: OK toggles
  the anime in the profile's favourites (the heart fills in). *Add to list* and the entry
  drawer save to the profile's local list as before.
- A stock Seanime server doesn't advertise profiles, and nothing changes.
- **Player preferences follow the profile** (`GET/PATCH /api/v1/profiles/me/player-prefs`,
  section `tv`; `src/features/player/domain/player-prefs-sync.ts`). Entering a profile replaces this TV's
  audio and subtitle languages, ignored subtitle labels, subtitles on/off and size, ASS
  rendering, autoplay, auto next episode, auto skip and its length, seek steps and speed with
  the profile's saved ones. A profile without saved values takes this TV's as its first copy.
  Changes are saved about 1.5 s after the last one, only to the profile in use. Video output,
  external player, gestures, the Wyzie key, per-file delays and stats stay on the TV. Servers
  without the endpoint keep the TV's preferences as before.
- The avatar grid ends with the licence line and the credits the CC BY 4.0 avatars need.

## Home: search button and scrolling

- The Anime tab's search is a round **search button** left of the nav bar (it used to
  be a 480 px text field there, which ran into the centred bar on the TV, whose font is wider
  than a desktop browser's). OK opens the same search screen as Discover's: the whole AniList
  catalogue, with "Watching · Ep 53" (or Planning, Completed...) under the titles that are in
  the profile's lists. It used to open a second screen that only filtered the server's library
  and so found almost nothing (#76).
- Up and Down move through the page's rows before they reach the floating nav bar or the
  search button (a row scrolled out of sight above used to lose to the bar on screen), and
  focusing anything on the first screen of a page scrolls it back to the very top, so the hero
  is whole again and Up from it reaches the search button and the bar.

## Search as you type

The LG system keyboard hands its text to the page only when it closes, so Discover ›
Search has its own keyboard: a letter grid for the remote (A–Z, 0–9, Space, Delete,
Clear), with suggestions next to it and results below that update as you type (250 ms
after the last key, from two letters on; a newer query cancels the older one). A keyboard
plugged into the TV types too. OK on the search field still opens the system keyboard.
Suggestions come from the Garceslab Anime server's title index (`GET /api/v1/search/suggest`),
which matches the start of any title or synonym: "ble" already suggests Bleach, and the line
under a suggestion shows the synonym that matched ("Attack on Titan" for Shingeki no Kyojin).
OK on a suggestion opens that anime's page. The results grid below is still AniList's search,
which matches whole words, so it may stay empty for a partial word ("blea") until it is
complete ("bleach"); after a first word the last one can be partial ("one pi"). When the
index has nothing (still downloading, turned off, an older server, or only filters set),
the suggestions fall back to the first AniList results.

## Episode tags

On a show's page (library and Torrents lists), episode cards can carry a small
pill in the top-right corner of the art: **CANON** (muted lilac outline), **FILLER** (orange),
**RECAP** (grey) or **MIX** (no source reports it yet). They come from MyAnimeList data through
the Garceslab Anime server (`GET /api/v1/anime/episode-tags/{id}`) and appear only for a show
that has at least one filler or recap episode, so an all-canon show looks as before. The first
visit of a show starts the server's fetch; the pills appear a few seconds later on their own.
No data (no MyAnimeList id, an older server, the APIs down) means no pills and no message.
Specials have no pill. The episode numbers are MyAnimeList's, so a show that MyAnimeList and
AniList split differently (a second cour numbered 13-24 on one and 1-12 on the other) can get
shifted pills.

The same pill shows outside the show's page: on *Continue watching* cards (including the
"Next: Episode N" upcoming ones), on the home hero's continue-watching slide, next to the
episode in the player's top bar, on the player's *Next episode* button (its name when
focused reads "Next: Episode 34" with the pill) and in the "Up next" countdown and the "Play
next episode?" prompt. The home screen asks the server for a few shows at a time, and the
answers are shared with the show's page and the player.

**Skip filler and recaps** (player *Settings*, off by default, follows the profile): auto
next and the *Next episode* button jump over FILLER and RECAP episodes to the next one that
isn't (MIX episodes are kept, as they carry part of the story), e.g. "Next: Episode 110
(skipping filler episodes 64–109)". It only acts when the show has tags; without them, when
the show ends on filler, or (downloaded files) when the episode to land on isn't downloaded,
next is the usual next episode.

## Playback

**Episode cards start in place.** On a show's *Torrents* tab, OK on an episode shows the
steps on that card at once ("Searching for a release…", "Preparing…") with *Back
to cancel*. While it starts, OK on another episode only says "Episode N is already starting.
Press Back to cancel it first."; a failure turns the card red with the reason (OK tries
again). It is the same start as Continue watching's, with the page's own stream mode and
auto-select toggles. The card shows only this start's own steps, never a message an earlier
stream left behind.

The built-in player is the TV's HTML5 video engine, not libmpv.

- **Containers and codecs:** whatever the TV's media pipeline decodes. That is usually
  MKV and MP4 with H.264 (8-bit, up to High profile), HEVC Main/Main10, VP9 and AV1
  video, and AAC/AC-3/E-AC-3 audio. HLS plays natively.
- **Direct play or transcoding (library files).** Before playing a library file, Tenji asks
  the server for its codecs and checks them against what the TV decodes:
  - It plays the file as it is (*direct play*) unless it knows the TV can't. Files it
    sends to the server's transcoder instead: **10-bit H.264 (Hi10P)**, common in anime
    BD encodes, and H.264 4:2:2/4:4:4, which LG's decoders don't support; 12-bit or 4:2:2
    HEVC; Dolby Vision on a TV without it; 4K on a Full HD TV; an unusual codec the
    browser says it can't decode; and a file whose default audio track is FLAC with more
    than two channels, which LG TVs play silently (see FLAC audio below), or TrueHD with
    no other track to fall back on. A toast says why ("Transcoding: this TV can't play
    10-bit H.264 (Hi10P)").
  - If a direct-played file still fails to decode, Tenji switches to transcoding once and
    carries on from the same position.
  - Transcoding needs FFmpeg on the server and *transcoding enabled* in its media
    streaming settings (and *direct play only* off). Without it, Tenji plays the file
    directly anyway, warns that it may not play, and, if it fails, says what the TV could
    not decode and how to turn transcoding on.
  - The transcode is H.264 + AAC over HLS, played through hls.js so that every playlist
    and segment request carries the server password (the TV's own HLS player can't add
    it). Leaving the player stops the server's transcode. On a TV known not to be 4K, the
    transcode's renditions taller than 1080p are left out, so it never switches to one.
  - Audio the browser says it can't play (e.g. DTS, TrueHD, sometimes Opus or FLAC) only
    gives a warning: the TV's file player often plays what its MSE check refuses.
  - Torrent and debrid streams play as they are (so did online streams, now parked); the server can't transcode
    them (Seanime 3.10's direct stream serves the file's bytes, and its transcoder only
    takes a file on the server's disk). When the TV can't play a torrent or debrid stream,
    the error names what it couldn't take (10-bit H.264 is read from the video track's
    decoder settings, FLAC from the audio tracks) and what to do: pick another release,
    or download the episode to the library, where the server can transcode it. When the
    server answers with an HTTP error instead (an expired link, a missing file), the error
    gives the status.
  - A file that hasn't started after 45 seconds counts as one the TV can't play. LG's
    player can wait forever without an error, notably on audio it doesn't play inside a
    video file: Vorbis, TrueHD, DTS on many models, and FLAC on some. Tenji warns when a
    torrent or debrid stream has no audio track the TV is known to play.
- **FLAC audio.** LG's video specs (webOS 6 to 25) list Dolby Digital, Dolby Digital Plus,
  AAC, PCM, DTS (some models) and MPEG audio in MKV, and FLAC only as a music file, in
  stereo. Reported on TVs: stereo FLAC in MKV plays on a C1 and a C3 (Jellyfin
  direct-plays it), FLAC with more than two channels plays silently or without its centre
  channel, and a webOS 26 TV loads stereo FLAC forever. So:
  - **Releases.** On webOS, before an auto-selected torrent or debrid stream, Tenji runs
    the server's auto-select itself (the same searches, the auto-select profile's filters
    and scores, cached debrid releases first). When the release it would pick mentions
    FLAC and a comparable one doesn't (same resolution, seeded enough to stream, cached
    if the first was), Tenji starts that one and says so; otherwise the server picks as
    usual. If the check takes over 25 seconds or fails, the server picks. The release list
    marks releases whose name mentions FLAC with a small amber *FLAC* badge. To make
    Seanime itself skip FLAC releases on every device, add `FLAC` to the excluded terms of
    its auto-select profile (Seanime's web interface).
  - **Audio tracks.** When the TV starts on a track it plays silently (FLAC with more than
    two channels) and the file has another one, the player switches to it, in the same
    language if there is one, and a toast says which. The audio menu shows each track's
    codec and marks the silent ones, and the preferred-language choice skips them.
    Browser tracks are matched with the file's by order when the counts and languages
    agree, else by title and language (webOS leaves out tracks it can't decode).
  - **Library files** starting on such a track are transcoded (all tracks become AAC).
  - Not done: decoding FLAC in the app. The TV's video element hands its audio to the
    platform, and the alternatives (MSE with FLAC in MP4, WebCodecs) need a demuxer in the
    app and are unverified on LG TVs.
- **Controls** are laid out as on YouTube on TV: title and episode at the top left, the
  seek bar across the bottom with the elapsed and total time under it, and one centred
  row of round buttons under that, play/pause in the middle and largest (rewind and
  forward by the seek step, next episode, audio & subtitles, settings and episodes
  around it). Play/pause has focus when the controls come up; the focused button turns
  white and shows its name under it. The controls fade in.
- **Seeking (scrubbing).** Left/right don't seek the video on every press: they move a
  target on the seek bar, shown with its time and how far it is from where you were
  (`+30s`), and Tenji seeks once, about 0.7 s after the last press, or at once on OK.
  Each seek of a stream sent through the server makes it fetch from a new spot and restart its
  subtitle reading, so ten quick presses are one seek. Holding left/right moves the
  target faster the longer it is held (a full episode in about eight seconds at top
  speed). Back while a target is showing drops it and does nothing else. With the
  controls hidden, left/right bring them up on the seek bar and start scrubbing right
  away; the rewind/forward buttons and ⏩/⏪ move the target too. Until the seek lands,
  the bar stays on the target. Without a known duration, the presses add up to one
  relative seek.
- **Torrent stream stats.** With the controls up, a pill at the top right shows the
  download speed, how much of the file is downloaded, the seeders and how far ahead of
  playback the video is buffered. It is shown only for torrent streams, once the
  server has sent its first stats, so it no longer shows: the server's torrent streaming
  (from peers) is parked and the TV streams through debrid only
  ([docs/features/streaming.md](../docs/features/streaming.md)).
- **Playback stats** (Info key) show the mode (`html5 · direct play`, or
  `html5+hls.js · transcode`), the file's codecs, why it is transcoded, and the TV model.
- **Chapters** of library files come from the server, so the seek bar shows them (and the
  chapter name while seeking) as on Android TV.
- **Background.** Pressing Home or switching inputs pauses playback where it is. If the TV
  released the video decoder meanwhile, the episode is loaded again at that position when
  the app comes back, with the same audio and subtitle tracks (including one added from a
  subtitle search) and speed. It comes back paused with the controls up, also when the
  episode was still loading as the app was hidden; resuming on its own is deliberately
  not done.
- **Leaving the player.** Back leaves at once, without asking: playback pauses, the player
  fades out (160 ms, opacity and scale with the Web Animations API) and the page underneath
  eases in. Back still closes an open panel or dialog first, then the controls. The controls'
  exit button leaves the same way; the remote's Stop key leaves and also ends the stream. The
  position goes to the server's watch history before the player closes.
- **Up next, Netflix-style.** With *Auto next episode* on, a small card comes up in the
  bottom-right corner while the episode keeps playing (nothing is dimmed): when the ending
  starts (the ED from the file's chapters or AniSkip, if it starts in the last three minutes),
  else when a next-episode Preview chapter starts, else in the last 90 seconds (the credits);
  never in the first half or during the opening, and only when the next episode has aired
  (an airing show is checked against its airing schedule; otherwise a non-focusable note in
  the same corner says when it airs, e.g. "Episode 1128 airs Sun, Dec 7, 9:30 AM", in the
  Schedule's time zone). It shows the next episode's art, name and tag, what *Skip filler
  and recaps* skips, and a *Next episode* button that fills up over 15 seconds and then plays
  it. *Watch credits* (or Back) hides it until the episode ends, when it comes back with a
  10-second countdown; *Cancel* (or Back) there stops it for this episode. Pausing hides the
  card. With *Auto skip OP / ED* on, the ED doesn't count. Chapter names are matched
  tolerantly (Intro/Opening/OP1, Outro/Ending/ED 2/Staff Credits, Preview, and Spanish,
  French, German, Portuguese and Japanese names) for the Skip intro / Skip ending buttons
  too; see [docs/features/episode-tags.md](../docs/features/episode-tags.md#chapter-names). The early-skip prompts
  ("Play next episode?", "Choose next episode source?" and the previous-episode ones) use the
  same corner card without a countdown.
- **Skip intro, Netflix-style.** When the opening starts, a single *Skip intro* button appears
  over the video in the bottom-right corner (no card, no controls bar) with the focus, so one OK
  press skips it, without pausing. It stays for the whole opening and fades out when it ends
  or once used; the ending gets *Skip outro*, but Up next wins. Left/right still seek,
  up/down show the controls (the skip pill stays in their row), and Back shows the controls
  and puts the button away for that opening. Nothing shows with *Auto skip OP / ED* on. It sits
  above the subtitle area (two lines at the chosen size, at least the bottom 22 %), so
  subtitles are never covered or moved. See
  [docs/features/episode-tags.md](../docs/features/episode-tags.md#skip-intro-and-skip-outro).
- **Next episode stays in the player.** For an auto-selected or previous-batch torrent or
  debrid stream, the next episode (the button, the countdown, CH+/CH−, or the episodes
  panel) starts from the player: it stops the current video, shows its loading screen with
  what the server is doing (searching, the chosen release, debrid status), and plays the
  new stream when it is ready. The old stream ends as the new one starts. Back on that
  screen cancels the start and returns to the show page. It goes to the show page instead
  when the picker is needed (a hand-picked release) and after a failed start (with a toast).
- **Debrid streams keep running** after you leave the player, in case Back was
  pressed by accident. The server goes on downloading the episode's file (it marks the whole
  file for download) and Tenji keeps the subtitle lines it sends meanwhile. Playing that
  episode again (its card, *Play*, or *Resume* on the card the Torrents tab shows, which has
  focus when you come back from the player) reopens the player at once where you left it,
  without asking the server for a new stream, so nothing is downloaded again. First a HEAD
  request checks that the server still serves that stream; if it doesn't (it restarted,
  another device started a stream, the torrent was stopped elsewhere), the episode starts
  afresh as usual.
  - The kept stream ends when another episode or video starts (torrent, debrid or library
    file), with *Stop* on that card, when the episode played to the end or the
    player failed, after 30 minutes nobody watched it, when the app is hidden (Home, another
    app, standby: a suspended TV runs no timers) and when it closes (sent as the page
    unloads, so not guaranteed). Stopping the stream on the server ends it too, and so does
    connecting to another server. Without a websocket at that moment (e.g. right after
    standby), the stream is stopped over HTTP instead (`/api/v1/debrid/stream/cancel`; the
    server's torrent streaming is parked, so the TV never calls its routes), but only after a HEAD request shows the server still
    serves it: that request stops whatever the server streams, and a TV that slept through
    another device starting a stream would otherwise stop that one.
  - Leaving the player gives up the server's player slot while the stream runs on. The
    server follows one player at a time and ignores every other device's player while that
    one stays connected, so a phone or browser playing meanwhile got no subtitles and no
    progress. Tenji sends `video-terminated` for a playback ID that isn't the stream's:
    VideoCore clears its player whatever the ID, while the direct stream and mediacore drop
    a termination of another playback, so the stream keeps running (Seanime 3.10.4; checked
    with two clients on a throwaway server).
  - Picking it up again tells the server the player is back (`video-loaded`) and reports a
    seek to where it starts: the server sends each subtitle line only once and ignores a
    second `video-loaded-metadata` after a seek, so the seek makes it read the subtitles again
    from there.
- **Resuming** ("continue watching") hands the start position to the TV's media pipeline
  with LG's `mediaOption` parameter, so it doesn't buffer from the start of the file first.
  If the TV rejects it, or the file hasn't loaded after 8 seconds, Tenji loads the file the
  usual way and seeks; if the file then plays, `mediaOption` is skipped for the rest of the
  session (a file the TV can't play at all doesn't count against it). *Not verified on
  a TV*: desktop Chromium plays the `<source>` but ignores the option, so the checks covered
  passing the position, the seek that follows and the fallback, not the speed-up.
- **Audio tracks** can be switched when the TV exposes them, which webOS does (since
  webOS 3). A track the TV plays silently is left on its own (see FLAC audio).
  The profile's preferred audio language is switched to as the tracks become known (the
  TV lists them after the subtitles, sometimes one by one) and again once playback is
  ready; see [docs/features/audio-tracks.md](../docs/features/audio-tracks.md). *Not verified on a TV yet.*
- **Subtitles** are drawn by the app.
  - **ASS/SSA** are drawn by libass, as mpv does on the other builds: fonts (the ones the
    file carries, from the server), styling, signs, positioning and animation. libass runs
    in WebAssembly ([JASSUB](https://github.com/ThaUnknown/jassub)) in a worker, drawing
    on a canvas over the video. *Subtitle styling* under Audio & subtitles switches to
    plain text lines instead (what's left of the dialogue, without signs), which is also
    used when libass can't start on a TV.
  - JASSUB draws when the browser reports a presented video frame
    (`requestVideoFrameCallback`). webOS shows the video on its own hardware plane and
    never reports one (seen on an LG C3, WebAppManager with Chrome 132), so libass got
    every line and drew none, on a canvas left at 300x150. While no frames are reported,
    the video's clock drives JASSUB instead (`manualRender`): about 30 times a second
    while it plays, and once after a seek, a pause, a track change or new lines. libass
    skips frames whose picture didn't change.
  - **SRT and WebVTT** are drawn as text in the subtitle size you pick.
  - **Releases the TV can't play** (Hi10p video; only DTS, TrueHD or FLAC 5.1 audio; no seek
    index) go to the server's conversion at once on a server that has it; a converted stream
    plays as HLS, and text read from image subtitles shows as a track
    ([docs/features/server-conversion.md](../docs/features/server-conversion.md)).
  - **Spanish translated by the server:** when the server translates a file without Spanish
    subtitles, direct play lists "Español latino (traducción automática)" with its progress,
    fills it in as lines are translated and switches to it once for profiles that want it, never
    over a track you picked ([docs/features/subtitle-translation.md](../docs/features/subtitle-translation.md)).
  - **PGS** (image subtitles of Blu-ray rips) in torrent and debrid streams are shown as
    the server decodes them, placed where the disc puts them.
  - For library files, embedded tracks are extracted by the server. This needs its
    media streaming module and FFmpeg on the server. PGS tracks of library files are not
    handled yet.
  - **Debrid streams play directly** on the TV by default (see *Direct play of debrid
    streams* below); the TV reads their subtitles itself.
  - **Debrid streams sent through the server** (and, before it was parked, the server's own
    torrent streaming) use the server's
    *direct stream*, the same mode the
    Seanime web player uses: the server serves the file with a type the TV accepts and
    reads its subtitle lines as it goes, sending them over the websocket once the player
    has loaded the file, and again from the new position after a seek. All embedded
    tracks are listed from the start; their lines fill in as the episode plays.
  - A subtitle track is turned on by the preferred languages (`es-419, spa, es, spanish,
    eng, en, english` by default: Spanish first; profiles with the old English-only default
    are moved to it once), or else the first track that isn't forced or signs & songs. Languages are
    compared by code (`spa`, `es`, `es-419` and "Spanish (Latin America)" are all Spanish;
    `es` never matches "Portuguese"), the file's default flag doesn't win over the
    preference, and the choice is made again when the profile's preferences arrive after the
    episode started, unless a track was picked by hand. See
    [docs/features/subtitles.md](../docs/features/subtitles.md). Choosing *Off* in the
    player keeps subtitles off for later episodes until a track is chosen again.
- **Not available:** downloads (parked in the whole app, [src/parked/downloads](../src/parked/downloads/README.md))
  and offline mode (as on the other TV builds), external
  players, picture-in-picture, audio delay.
- **Online streaming is parked** (the anime page has no Online tab and Continue watching
  never opens one, [src/parked/onlinestream](../src/parked/onlinestream/README.md)). The player
  can still play an online source:
- **Online streams** go through the Seanime server's proxy (`/api/v1/proxy`, the one the
  Seanime web player uses), video and subtitle files alike. A packaged webOS app can't
  send the `Referer` many hosts require, and most hosts don't answer its CORS requests;
  the proxy adds the source's headers and rewrites HLS playlists so every segment goes
  through it too. HLS plays through hls.js. The proxy follows the server's security mode:
  in strict mode it won't fetch from private-network addresses.

## Live connection

Torrent and debrid streams are started and followed over a WebSocket to the server
(`/events`). A packaged webOS app runs from `file://`, so the browser sends `Origin: null`
with that handshake, and a page can't change the header. A Seanime server without a
password answers it with 403 ("requires either a server password or a trusted local
origin"): the check keeps websites in a browser away from the server. Requests that carry no
Origin at all, like the native apps' and the TV app's HTTP requests, pass.

So the IPK carries a JS service, `app.seanime.tenji.service` (`webos/service/`), that opens
the WebSocket from Node, which sends no Origin, and relays it to the app over the Luna bus:

- The app calls `luna://app.seanime.tenji.service/connect` with the `ws://` or `wss://` URL and
  `subscribe: true` through `PalmServiceBridge`. The subscription answers
  `{event: "connecting", socketId}` right away, then `open`, `message` (text frames), `error`
  and `close` (code, reason) as the socket goes. `send` and `close` take the `socketId`.
- On the app's side, `src/lib/webos/luna-websocket.ts` wraps this in the part of the browser's
  `WebSocket` that `websocket-provider.tsx` uses, so reconnecting, the close codes in Settings
  and `websocketLastCloseAtom` work as before. A refused or failed handshake closes with 1006
  after an `error` naming the cause, e.g. `Unexpected server response: 403`.
- Cancelling the subscription closes the server socket. The app cancels it when it closes a
  socket, and the bus cancels it when the app exits. The service exits 35 seconds after its
  last subscription ends.
- The service is `ws` 7 bundled by esbuild for Node 8.12, the Node of webOS 5 and 6; webOS 22
  and 23 have Node 12, later releases newer. `webos-service` comes with the TV and is not
  bundled. ws 8 needs Node 10, so `package.json` pins ws 7 and the build checks for it.
- `webos/build.mjs` writes it to `usr/palm/services/app.seanime.tenji.service/` in the IPK
  (`service.js`, `package.json`, `services.json` and ws's license), lists it under `services`
  in `packageinfo.json`, and makes that directory 0777, as LG's `ares-package` does. LG
  requires the service ID to start with the app ID followed by a dot.
- **Without the service** (the bus answers "Service does not exist" or refuses the call), the
  app uses the page's own WebSocket for the rest of the session. With no server password
  that is refused, and Settings and the stream error ask for a password, as they did before
  the service existed.

**When the connection comes back** (#121): events the server sent while the socket was down are
lost, so on a reconnect (not the first connection) the app reads again the server status,
the library and *Continue watching*, the watch history and each episode's saved position, the
open anime page and its episodes, and the home's upcoming and missing episodes
(`src/api/components/use-resync-on-reconnect.ts`, rules in `src/lib/reconnect-resync.ts`, tested
in `tests/reconnect-resync.test.ts`). At most once every **15 seconds**, so a connection that
keeps dropping and coming back doesn't refresh everything again and again. A reconnect held back
by those 15 seconds isn't lost: one more re-sync runs when they end (if the connection is up
then), so a second outage soon after the first still gets what it missed; and not when the
app reopens the socket itself because the server gave it a new client id (right after the first
load), unless that reconnect took longer than 3 seconds. Torrent searches and file lists are not
refetched.
A stream start that was in flight can't be asked for its state (the server has no route for it),
so it keeps waiting until the stream comes or the server's stall limit ends it.

Settings › *Live updates* says "Connected through the app's relay service" when the socket
goes through it. In the debug logs every WebSocket attempt shows `via: "relay"` or
`via: "browser"`, and the relay's errors come through as the socket's `error` events. The
service also writes `[relay]` lines (without the password token) to the TV's system log; with
Developer Mode, `ares-inspect --device tv --service app.seanime.tenji.service --open` opens
its inspector.

## About this TV

The version line at the top of Settings says which build is installed: `v1.0.0` for a stable
release, `v1.0.0 · nightly (abc1234)` for a nightly (with its commit) and `v1.0.0 · dev` for a
build made by hand. The same facts are in `build.json` next to `appinfo.json` in the installed
app; see [docs/releases/releasing.md](../docs/releases/releasing.md#release-channels).

When the Garceslab server has a TV updater configured, Settings also has an *Updates* section,
and a small banner at the top right offers a new build, installed only after you confirm; see
[docs/features/tv-updates.md](../docs/features/tv-updates.md).

On webOS, Settings shows *Live updates*, the state of the websocket to the server, with how
the last connection closed and whether it goes through the relay service. Torrent and debrid
streams are started and followed over it, so without it they can't start; Tenji then says so
instead of waiting.

Settings also shows the model, webOS version (the platform version the TV reports,
e.g. 6.3.0), panel resolution, HDR10 and Dolby Vision support, and which notable video
formats the browser says it decodes, which helps with bug reports. The same facts feed the playback
decision above (4K files on a Full HD panel, Dolby Vision). They come from
`webOSSystem.deviceInfo`/`PalmSystem.deviceInfo` and two Luna calls through
`PalmServiceBridge` (no webOSTV.js): `com.webos.service.tv.systemproperty/getSystemInfo`
(model, firmware, UHD) and `com.webos.service.config/getConfigs` (HDR10, Dolby Vision, panel
resolution). `appinfo.json` declares their access control group (ACG), `systemconfig.query`,
which webOS TV 26 enforces when `requiredACG` is present and webOS TV 27 requires. LG's ACG
guide lists it for `getSystemInfo` and for webOSTV.js's `deviceInfo()` (which reads the same
configs); `getConfigs` has no row of its own, so this is an assumption to check. A refused
or unanswered call (3 seconds) just leaves that fact unknown, and unknown never triggers
transcoding.

## Look and feel

- **Transitions.** Switching tabs slides the new one in from the side its nav item is on;
  opening a page slides it in from the right and Back eases the previous one in from the
  left. They are Web Animations on opacity and transform, which the TV composites without
  JavaScript per frame (`src/components/tv/tv-screen-transition.tsx`).
- **Library hero.** The backdrop cross-fades between titles, the text eases in, and the
  current page dot fills up until the next title. It doesn't rotate while one of its
  buttons has focus. Its buttons stay in place whatever the title's length. Watch progress
  is a short meter next to the episode ("19m left") and the button says *Resume*.
- **Under the nav bar.** Lists scrolled up under the floating nav bar fade into the
  background (`tv-nav-scrim.tsx`; Android TV uses `fadingEdgeLength` for this).
- **Speed.** Focus highlights scale with CSS transitions, rows know their card sizes up
  front, and cards re-render only when their own data changes. Measured in desktop Edge
  slowed to about TV speed: arrow keys use a third to a fifth of the CPU they did, and
  going back to the library blocks the screen 15-30 % less.
- **Card images.** Covers in rows (and episode and character cards) load only when the
  card is within half a screen of view, in any direction, and are dropped once it is a
  full screen away; coming back reloads them from the browser's cache
  (`src/lib/webos/viewport-tracker.ts`, `src/shared/ui/tv-lazy-image.tsx`). On Discover that keeps
  50-95 covers in the page instead of 130-140, and in desktop Edge slowed to TV speed a
  held Right arrow no longer drops frames. Android TV and tvOS load images as before.

- **Visual refresh (Garceslab Anime).** The anime page, cards and rows borrow the web
  app's look: a tall banner faded into the page with the cover softly tinting the whole
  page, web-like card gradients, the signal-tower *Releasing* badge on airing anime, and
  web-like titles and spacing. Each effect has its own switch in
  `src/lib/tv/visual-flags.ts` (what it draws and what it costs is written there); turn
  any of them off for a build with
  `EXPO_PUBLIC_TV_VISUAL_OFF=ambientBackdrop,cardGradients npm run build:webos`
  (`all` restores the earlier look). None of them uses `filter: blur()`,
  `backdrop-filter` or shadows on cards; the only animation is still the focus scale.
- **Schedule.** The nav bar's *Schedule* tab is the web's release calendar as a week
  grid: seven day columns, Monday to Sunday like the web, today outlined in lilac, each
  day listing its episodes with a small cover (AniList's `medium` size), the airing time
  in the app's time zone (Settings → Time zone), the title, the episode and
  whether it has aired or been watched. *Previous week*, *This week* and *Next week* move
  up to four weeks either way. (The web shows a month; at TV distance a month's cells
  would only fit a line of text per episode, so the TV shows a week that fills the
  screen.) Arrows move up and down a day and across days (empty days are skipped);
  focus starts on the next episode to air; OK opens the anime and Back returns to the
  same episode; Back on the tab works as on the other tabs. The list comes from the
  server's schedule (per profile); a server without it, or a failed request, falls back
  to each list anime's next episode from the collection.

## Remote control

The arrow keys, OK and Back work as on Android TV. LG remotes also have these keys:

| Key | In the player | Elsewhere |
| --- | --- | --- |
| Red | Audio & subtitles (press again to close) | |
| Green | Episodes | |
| Yellow | Skip the intro or outro when the button is offered (as OK on the floating *Skip intro* button), otherwise show the controls | |
| Blue | Settings | |
| Info | Show or hide playback stats | |
| Stop | Leave the player and end the stream (Back keeps it running; see Playback) | |
| CH+ / CH- | Next / previous episode (asks first when much of the episode is left) | Page up / down through a list or grid |
| 0 to 9 | Jump to 0 %, 10 % … 90 % of the episode | Type into a text field |
| Play, Pause, ⏩, ⏪ | Play, pause, move the seek target (see Seeking) | |

Android TV remotes that have these keys get the same player shortcuts.

**Magic Remote pointer.** Moving the pointer shows the player controls, clicking the
video pauses or plays, and clicking the timeline seeks to that spot. Pressing on the
timeline and dragging shows the target as you move; letting go seeks there, once.
Focus follows the pointer. When the pointer hides or a system overlay takes it, the
D-pad highlight comes back.

**Dragging.** Press the wheel (OK) on a row and move the pointer to drag the row sideways,
or on the page to drag it up and down; let go while moving and it glides on a little. A
press that moves less than 12 px is a click, and the click that ends a drag doesn't open
the card under the pointer.

**Pausing with the wheel.** The wheel is the OK button. In the player, pressing it while
the controls are hidden pauses or plays (and shows them); with the pointer showing, so
does clicking the video. When the controls are up, OK presses the focused button as usual.

**Scrolling with the arrows.** Lists and the page glide to the focused card. Holding an
arrow key or tapping it quickly extends that one movement rather than starting a new
animation for every step.

**Wheel.** With the pointer showing, the wheel scrolls the page; over a row that only
scrolls sideways it scrolls the row once the page can't scroll further that way (at its
end, or on a screen that doesn't scroll). Rows used to come first, and on Discover, where
rows fill most of the screen, the wheel slid rows sideways instead of scrolling down.
Without the pointer (after an arrow key), each notch moves focus one step up or down
through the list, as LG asks apps to keep the wheel working in 5-way mode. In the player
it does nothing.

**Leaving the app.** Back on the first screen calls `platformBack()`, which shows the
system's exit popup on webOS 6 and later. Keys held while the app goes to the background
are released, so a long seek doesn't continue when you come back.

### Not yet verified on a TV

- **CH+/CH-.** LG's Magic Remote key table marks *Channel +/-* as not available to apps,
  so some TVs may keep these keys for themselves. They are mapped to keyCodes 33/34
  (PageUp/PageDown) in case a TV delivers them; the player's buttons and panels cover the
  same actions.
- **OK in pointer mode.** If a TV sends both a keydown 13 and a click for one OK press, a
  button would fire twice. This needs checking on a TV before adding any de-duplication.
  Pausing from the wheel already counts only one of the two (within 400 ms).
- How scrubbing feels with a real remote: LG's key repeat delay and rate decide when a
  held arrow starts moving the target, and dragging the timeline with the Magic Remote.
  Checked with unit tests and the typecheck only.
- Pausing with the wheel, and how dragging feels with a real Magic Remote. Dragging was
  checked in desktop Chromium with a mouse.
- How far one wheel notch scrolls (`deltaY` per notch) on a real Magic Remote.
- Playback of the transcoded HLS stream, and whether `canPlayType`/`MediaSource` answers
  on a TV match what its file player really decodes. Desktop Chromium was used for the
  checks: the open-source build has no H.264, so the transcode's requests (all
  authenticated) were checked but not its picture.
- The real answers of the Luna calls on each webOS version, and ACG enforcement on webOS 26.
- Whether `mediaOption` resumes faster on a TV (see Resuming).
- FLAC on a TV (see FLAC audio): which FLAC streams the C3 plays, the switch away from a
  silent track (the order and language tags webOS gives `audioTracks`, and whether it
  takes the switch before playback starts), and that the client's auto-select picks what
  the server would. These were checked with unit tests against the server's code, not
  on a TV or a server.
- libass on a TV: draws ASS subtitles and signs on an LG C3 (webOS with Chrome 132,
  installed from `file://`) since the video's clock drives it. Still to see: its speed with
  heavy typesetting. If it fails, subtitles fall back to plain text. JASSUB's worker needs Chromium 80 for `type: "module"`; the
  build makes it a classic script, so webOS 6 may run it too.
- PGS placement was checked with a test image, not a real Blu-ray track.
- Leaving the player and resuming a kept stream: checked by typecheck, unit tests of the
  bookkeeping, the Seanime 3.10.4 server source, and against a real server in desktop
  Chromium (leaving keeps the stream, resuming brings the subtitles back, another device's
  player is heard after Back). Still to see on a TV: whether the exit fade also fades the
  video (webOS may draw video on its own plane, in which case the paused frame stays until
  the player closes), how long resuming takes, and whether the stream ends when the app is
  closed.
- The relay service on a TV (see Live connection). The relay was tested against a local `ws`
  server, the app's side through a stand-in `PalmServiceBridge`, and the built bundle with a
  stand-in `webos-service`, all in Node 22. Still to check on a TV: that Developer Mode and
  Homebrew Channel installs start the service; that the bundle runs on Node 8.12 (webOS 6)
  and Node 12 (webOS 22/23); that `PalmServiceBridge` delivers every subscription answer and
  passes on `cancel()`; that a passwordless Seanime accepts the relay's handshake from
  another machine; and that large server messages pass over the bus. LG documents no size
  limit for Luna messages. LG's ACG guide doesn't say whether webOS 26 checks an app's
  calls to its own service; a refused call counts as a missing service.
- Launch parameters (see Start screen): that the TV fills `launchParams` and the events'
  `detail` as LG documents, on the first launch and on a relaunch.
- Profiles: the picker, the PIN keypad with the remote's number keys, the on-screen
  keyboard and the episode cards' start were driven in desktop Chromium (arrows, Enter,
  digits, keyCode 461) against a local server, with the stream start stubbed. Still to see
  on a TV: the number keys of a real LG remote, how the avatars (SVG) look, that resuming
  the app from the background keeps the profile and a cold launch asks again, and a real
  stream start from an episode card.
- Whether a sideloaded app really can't show a toast or put cards on the home screen of
  the C3. That is what LG's docs and staff say (see Start screen); it was not tried.

## Direct play of debrid streams (default)

Debrid (TorBox) streams play **directly**: the server only resolves the link and the
TV's `<video>` plays it, with the MKV's own subtitles read on the TV. This is what lets
**up to three TVs watch at the same time** (the server keeps one *viewing slot* per
device; see `docs/features/phase2-direct-play.md` in the server repository, and [docs/features/direct-play.md](../docs/features/direct-play.md)). Library
files play as before; online streaming ([parked](../src/parked/onlinestream/README.md)) and the server's own torrent streaming are parked
([docs/features/streaming.md](../docs/features/streaming.md)). Build with `EXPO_PUBLIC_DIRECT_PLAY=0`
to send every debrid stream through the server instead.

The phase 1.5 test build still builds side by side, with the loud failure dialog:

```bash
WEBOS_APP_ID=app.garceslab.anime.directtest WEBOS_APP_TITLE="GA Direct Test" npm run build:webos
# -> dist/webos/app.garceslab.anime.directtest_<version>_all.ipk
```

Any app id containing `directtest` (or `EXPO_PUBLIC_DIRECT_PLAY_TEST=1`) makes a test
build.

- **Getting the link:** the app starts the debrid stream with the `externalPlayerLink`
  playback type: the server takes a viewing slot for the TV, resolves the TorBox link and
  sends it, and the stream's status, to this TV only (`external-player-open-url`),
  without starting its direct stream. When all slots are taken the episode card says
  *"All 3 viewing slots are in use (Ana, Bob and Carl). Try again when someone stops
  watching."*
- **Video:** the link goes straight into the TV's `<video>` once the file's header is read
  (3 unpaced requests in 2 round trips). With subtitles on, the shown track's lines of the
  first 20 s are read while the `<video>` loads and play waits for them, at most 1.5 s after
  the video could start; the other subtitle and font reads come after the first frame.
  Playback stats show how long each step of the start took (see *How fast a stream starts* in
  [docs/features/direct-play.md](../docs/features/direct-play.md)).
- **Subtitles:** read on the TV from the MKV with HTTP Range requests
  (`src/features/direct-play/domain/mkv/`): the header (Tracks, Cues) first, then only the subtitle blocks.
  TorBox's CDN answers **429** to a client that sends many requests while its `<video>`
  streams from it, so the reads are few and large: the blocks the Cues point at are
  merged into one read when less than 2 MiB lies between them (at most 6 MiB a read), one
  request at a time and at least 1 s apart (`EXPO_PUBLIC_DIRECT_PLAY_MIN_GAP_MS` at build
  time changes the gap). The lines from the playhead up to 90 s ahead come first; the rest
  of the file follows in the background (2 s between reads), forward to the end and then
  back from the playhead to the start, merged the same way, so a resume mid-file costs
  about as many reads as a start at 0. The background stops while the video buffers or
  seeks. A 429 or 503 waits for Retry-After (when the CDN lets the page read
  it) or 2 s, 4 s, … up to 60 s and tries again quietly; reading only gives up, with the
  dialog below, after several failures in a row **and** with no lines near the playhead.
  Without Cues for the subtitle blocks, the file is read in 4 MiB chunks a minute ahead of
  playback (a second download, paced to playback). Subtitle and font reads start at the first
  frame; fonts (the Attachments element) are read in a few large reads right after the
  playhead's subtitle read. ASS is drawn with
  JASSUB/libass with the file's fonts, SRT as text. Image subtitles (PGS) are not read.
- **CORS:** the reads use `fetch` first. If the CDN doesn't allow the app's origin, the
  ranges go through the app's JS service (`range` method), never the video (the test
  build says so in a toast). TorBox's CDN allowed it on the C3 (`Origin: null` with Range).
- **Audio:** the file's audio tracks are listed from the header; switching uses the
  `<video>`'s `audioTracks`.
- **Progress:** reported per profile as the native apps do it (manual tracking, which
  marks the anime as watching, continuity every 15 s, the episode marked watched at
  its ending credits or 85 %, whichever comes first). Leaving the player frees the TV's viewing slot.
- **Failures retry direct play first:** if the TV can't play the link, or can't read the
  file's header, it asks the server for a fresh link to the same release and file (no
  auto-select again; links expire and CDN nodes fail) and plays it directly again, up to
  3 times, 2 s, 4 s and 8 s apart (longer while the CDN asks to back off), showing
  *"Retrying direct play (2/3)…"*. A retry restarts the stream as the same device, so it
  never takes another viewing slot. Only after the third failed retry does the same
  release start once through the server's direct stream (*"Playing through the server
  instead."*). Failures a fresh link can't fix go to the server at once: MediaError 3
  (decode), and MediaError 4 on a link whose header the TV read or whose video codec it
  can't play. A video failure later in the episode retries the same way at its position
  (the count starts again after a minute of playback), then shows the error screen with
  **Retry via server**. Subtitles that stop loading part way, or a CDN rate-limiting
  (429) the subtitle or header reads, only say so: the video keeps playing direct.
  The test build instead opens a dialog that says what failed ("Direct play failed:
  reading subtitles: …") with **Retry via server**.
- **Slot ended by the server:** *Stop* in Settings → Profiles on another device, or the
  same profile starting to watch elsewhere, closes the player with a message. A slot
  that lapsed while the player stayed open (idle, websocket gap) is taken again quietly.
- **Diagnostics:** turn on **Playback stats** (Info) to show the direct-play panel (for
  support): which direct retry the link is (0/3 to 3/3) and why the last one failed, reader
  path and CORS, container and muxer, codecs, **CDN requests, 429/503 answers, retries,
  bytes, the read in flight and any backoff**, subtitle tracks with lines read, strategy,
  fonts, audio tracks and `audioTracks` support and switches, buffered
  ranges, the last seek's latency, MediaError and errors. The same summary goes to the
  debug log (see below) every minute and when the episode closes, prefixed
  `[direct-play] Direct play summary`. It never contains the link.

`npm test` covers the parser on generated samples (`tests/fixtures/mkv/make-fixtures.sh`).

## Debug logs

A TV has no clipboard or share sheet, so Settings › **Diagnostics** keeps logs on the TV
and can stream them to a computer on the same network:

1. On the computer, in this repository, run:
   ```bash
   npm run debug:logs
   ```
   It prints the addresses to use (port 8787) and writes everything it receives to
   `debug-logs/tenji-<date>.log`. Let Node through the firewall if Windows asks.
2. On the TV, open Settings › Diagnostics and turn on **Debug Logging**.
3. Open **Log Receiver** and enter the computer's address, e.g. `192.0.2.20` (the port
   defaults to 8787). The TV sends a test request and shows whether it got through.
4. Reproduce the problem. Lines appear in the terminal as they happen. **Send Saved Logs**
   sends everything saved on the TV so far, including what was logged before a receiver
   was set; the receiver skips lines it already has.

The TV keeps the last 1,500 entries while logging is on, across restarts. Tokens and
passwords are replaced with `[redacted]` before logs leave the TV. **Test Connection** asks
the server for `/api/v1/status` and logs the result. The text under it shows what the app
thinks of the server (`reachable`, `unknown`, which shows as "Checking server", or
`unreachable`), the network, the WebSocket, and what last changed that state.

The connection is logged at each step: NetInfo, every change to the server state and what
caused it, every WebSocket attempt with its close code and how long it stayed open, every
request's status and time, and the app being suspended, resumed or relaunched. The same
switch exists on phones under Profile › Logs.

With Developer Mode, `ares-inspect --device tv --app app.seanime.tenji --open` also opens
Chrome DevTools on the running app.

## Developing

```bash
npm run dev:webos
```

Open http://localhost:8083 in Chrome at 1920×1080. Arrow keys, Enter and Escape (Back)
act as the remote. The `SEANIME_WEBOS=1` environment variable switches Metro to the
webOS setup (see `metro.config.js`):

- `src/lib/webos/` holds the react-native-tvos APIs for the web:
  - `TVFocusGuideView`, `useTVEventHandler`, `hasTVPreferredFocus` and `requestTVFocus()`
  - the D-pad focus engine (`spatial-navigation.ts`)
  - remote keys, the Magic Remote pointer and wheel, and Back handling (`remote.ts`,
    with the key map in `remote-input.ts`)
- `modules/expo-mpv-player/src/*.web.ts(x)` is the HTML5 `<video>` stand-in for the
  libmpv view.
- `src/lib/player/web-playback-plan.web.ts` decides how a source is played (direct or
  transcoded, extracted subtitles, chapters, start position), with the rules in
  `src/lib/webos/playback-capabilities.ts` and the TV's facts from `device-info.ts` and
  `luna.ts`.
- `webos/build.mjs` builds the app. The web part, shared with the Samsung build
  (`tizen/build.mjs`, see [tizen/README.md](../tizen/README.md)), is in `webos/web-app.mjs`:
  it makes every URL relative so the app works from
  `file://`, and lowers JS/CSS to Chromium 79: Tailwind's cascade layers, `@property`,
  `translate`/`scale`/`rotate` and logical shorthands such as `padding-inline` are
  rewritten. Flexbox `gap` and `aspect-ratio` can't be, so webOS 6 ignores them.
  CSS that react-native-web makes at runtime never passes through the build;
  `src/lib/webos/ordered-css-stylesheet.ts` rewrites what old engines drop there
  (`overflow: clip`). It also adds polyfills and JASSUB. `build.mjs` then bundles the
  JS service (`webos/service-build.mjs`) and writes the `.ipk`.
- The same bundle runs on Samsung Tizen TVs; `src/lib/webos/tizen-platform.ts` tells them
  apart at runtime (`window.tizen`) for the remote keys, leaving the app, and the audio rules.
- `webos/service/` is the JS service that relays the WebSocket (`relay.ts`, entry point
  `service.ts`), and `src/lib/webos/luna-websocket.ts` is its counterpart in the app. A
  desktop browser has no Luna bus, so `npm run dev:webos` uses the browser's WebSocket.
  `tests/webos-websocket-relay.test.ts` covers both sides.
