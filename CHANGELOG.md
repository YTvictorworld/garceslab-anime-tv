# Changelog

All notable changes to this project will be documented in this file.

## Garceslab Anime v1.1.0

- ⚡️ Episodes: Mark episodes as watched with the new eye button in the player and under every episode on the anime page #51
- ⚡️ Episodes: An episode counts as watched at the start of its ending credits or at 85 %, whichever comes first, and never when you leave earlier #51
- ⚡️ Player: "Next episode" before the end offers Mark as watched and continue, Continue without marking or Cancel #51
- ⚡️ Anime page: Seasons row with the franchise's seasons, movies, OVAs and specials, and your progress on each #49
- ⚡️ Settings: Choose your time zone for the Schedule and airing times; it follows your profile #62
- ⚡️ Updates: Update banner that shows what's new and installs a new version with one button (needs a server with TV updates set up) #27
- ⚡️ Updates: Settings → Updates with the installed and new version, Install, Skip this build and the last install #27
- ⚡️ Settings: The version line shows whether this is a stable or a nightly build #16
- ⚡️ Player: Episodes start playing faster #55
- ⚡️ Player: The Up next card comes up at the ending credits, or in the last 90 seconds #42
- ⚡️ Player: "Episode N airs …" note when the next episode hasn't aired yet #42
- ⚡️ Player: Skip intro and Skip ending recognise many more chapter names, in several languages #42
- ⚡️ Subtitles: Spanish first in the default subtitle languages (Latin American Spanish, any Spanish, then English) #35
- 🦺 Player: Episodes start with their subtitles already on screen #59
- 🦺 Player: Your preferred subtitle track is selected from the start; forced and Signs & Songs tracks no longer win over full ones #35
- 🦺 Player: Your preferred audio track is selected from the start on dual-audio releases #41
- 🦺 Player: The Up next card and Next episode button show for shows that are still airing #42
- 🦺 Player: Fixed a subtitle line that went missing at the same spot every time in some files #45
- 🦺 Player: Subtitle lines before a resume point no longer take many minutes to load #52
- 🦺 Episodes: Finished episodes are always saved as watched, even if the first save fails #48
- 🏗️ Releases: Nightly pre-release on every change, with the change list the update banner reads #16 #26
- 🏗️ Testing: GA Test app for pull requests, installed next to the normal app with a TEST ENVIRONMENT tag #29 #32
- 🏗️ Tests: A test no longer fails now and then on a busy machine #34
- 📝 Contributing: Squash-merge policy, checked and plain-language PR titles, sub-issues for partial work #23 #38 #57

## Garceslab Anime v1.0.0

- 🎉 First release of Garceslab Anime TV, the LG webOS app for a self-hosted Garceslab Anime server, based on Seanime Tenji v0.4.0
- ⚡️ Profiles: "Who's watching?" on every launch, with a PIN keypad that also takes the remote's number keys
- ⚡️ Profiles: Create, edit and delete profiles on the TV, with avatars and an optional PIN
- ⚡️ Profiles: Avatar profile switcher at the end of the menu bar
- ⚡️ Profiles: Each profile keeps its own list, progress, settings and player preferences on the server
- ⚡️ Anime page: Favourites and the entry editor
- ⚡️ Player: TorBox streams play directly on the TV, with subtitles read from the file, so up to three TVs can watch at once
- ⚡️ Player: If direct play fails, the TV retries with a fresh link before playing through the server
- ⚡️ Episodes: CANON / FILLER / RECAP / MIX tags on episode cards, Continue watching, the home banner and the player
- ⚡️ Player: Skip filler and recaps, and a Netflix-style Up next card with a countdown
- ⚡️ Home: Episode cards and Continue watching start playback in place, with progress and Back to cancel
- ⚡️ Home: Upcoming cards for airing shows you are caught up on
- ⚡️ Schedule: A week calendar with the airing time of every episode in your lists
- ⚡️ Search: Own on-screen keyboard with suggestions as you type
- 💄 UI: Lilac Garceslab Anime look, tall banners and the Releasing badge
- 🦺 Remote: The D-pad no longer lands on controls of a hidden tab; the Magic Remote wheel scrolls the page first
- 🦺 Player: Episodes resume from 10 seconds in up to 90 %
- 🔧 Updates: Seanime Tenji's over-the-air updates are off; the app checks this project's releases instead
- 🏗️ Releases: Own version number and a release workflow for the webOS package

## Before the fork

Everything below is Seanime Tenji's own changelog, up to v0.4.0, the version Garceslab Anime TV is based on.

## v0.4.0

- ⚡️ TV: Added Discover and Settings shortcuts to the empty library screen
- 🦺 Player(Android TV): Fixed controls and dialogs hidden behind video
- 🦺 Player(Android TV): Fixed playback getting stuck after quick seeks
- 🦺 Player(Android): Fixed https streams failing to open
- 🦺 Player(Android): Fixed black screen when resuming playback
- 🦺 Player(tvOS): Fixed crash when playing AV1 files
- 🦺 Player(TV): Fixed Play and Pause buttons on the remote
- 🦺 Player: Fixed the app freezing when a video stalls
- 🦺 Player: Fixed stream request headers containing commas
- 🦺 Player: Fixed preferred subtitle language not applying to subtitles added after the video loads
- 🦺 Player: Fixed Up next countdown cancelling at the end of an episode
- 🦺 Playback: Fixed episodes marked as watched when a stream fails
- 🦺 Download: Fixed batch torrents starting a stream instead of downloading
- 🦺 Server: Fixed getting sent back to the setup screen after connecting
- 🦺 TV: Fixed focus getting lost after leaving a text field
- 🦺 Android: Fixed navigation bar scrim
- ⬆️ Player(Android): Upgraded mpv
- ⬆️ Upgraded to React Native 0.88 / Expo SDK 58

## v0.3.0

- 🎉 New Releases: AndroidTV and tvOS
- ⚡️ Player: Buffered progress in seek bar
- ⚡️ Player (Android): SubRip subtitles now get a usable fallback font
- ⚡️ Player: Playback stats
- ⬆️ Upgraded to React Native 0.85 / Expo SDK 56

## v0.2.0

- ⚡️ UI: Handling of larger screen sizes
- ⚡️ Player(Android): Use gpu-next for hardware decoding by default
- ⚡️ Player(Android): Support for mpvEX
- ⚡️ Playback: Support watching downloaded episodes in external player
- ⚡️ Player(iOS): Pause playback when phone locks
- ⚡️ Torrent streaming: Preload next episode when enabled
- ⚡️ Debrid streaming: Show cached torrent indicator
- ⚡️ Discover: Aired Recently section
- ⚡️ Schedule: Missing and upcoming episodes
- ⚡️ Search: Tag and minimum score filters
- ⚡️ My List: Tag filters
- 🦺 Download: Handling of episodes with multiple files
- 🦺 Playback: Fixed continuity updates using stale progress
- 🦺 Settings: Refresh app data when server settings change
- 🦺 Discover: Fixed sections loading the wrong data
- 🦺 UI: Restrict anime entry bottom bar width on larger screens
- 🦺 Core: Added cancellation and timeout handling
- 🦺 Core: Refactored websocket handling

## v0.1.21

- ⚡️ Refactored support for mobile server downloads
- ⚡️ Android: Trust local certs
- 🦺 iOS: Potential fix for orientation restoration issues

### OTA (6/23):

- 🦺 Bypass offline mode check when changing server url
- 🦺 Player: Fixed double tap backward seek #10

## v0.1.20

- 🎉 Alpha release

### OTA (6/10):

- ⚡️ Player: Option to disable subtitles
- ⚡️ Torrent search: Support for search across providers
- ⚡️ Torrent search: Redesigned layout and smart search params
- ⚡️ Manga: Improved zooming handling
- 🦺 Local Manga: Fixed cache pollution causing incorrect chapters being shown
- 🦺 Android: Use stepper instead of slider for score
- 🦺 Logs: Fixed log entry size causing crashes
- 🦺 Player: Fixed overlays being stuck
- 🦺 Player: Fixed persistent homebar indicator on iOS
- 🦺 Home: Fixed part of the library not showing up when switching off offline mode

### OTA:

- ⚡️ Manga: Double tap to zoom in/out
- 🦺 Auth: Bypass status check when switching to offline mode
- 🦺 iOS: Fixed websocket issues causing stream starts to fail
- 🦺 Android: Add dynamic safe insets to navbar
