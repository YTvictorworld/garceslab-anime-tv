# Online streaming: parked

Parked in Garceslab Anime on 2026-12-20 (refactor step T-11, decided on 2026-12-09; TV issue
#105, server #136). The old code is deleted; this folder keeps what a future implementation has
to meet.

## What it did

With *online streaming* on in the server's settings, the anime page had an **Online** tab (TV
and phone): the server searched online stream providers (extensions) for the anime, listed its
episodes, and the episode played the provider's HLS or file source in the app's player, with a
choice of server and quality, sub or dub, and a manual match to the provider's entry (the
phone's sheet, the TV's drawer). Continue watching opened such an episode on the Online tab and
played it, when the server had no stream or library source for it.

## What changes now

The app behaves as if the server's *online streaming* setting were off, which is how the
Garceslab Anime server runs it:

- the anime page has no Online tab (TV and phone), and a request for that tab opens Library;
- Continue watching never chooses online streaming for an episode (it falls back to the
  library, as with the setting off);
- the player's settings for the online provider's server and quality are no longer written.

## What is kept

- `contracts/index.ts`: the `OnlineStreaming` interface and its types.
- **The player can still play an online source** (HLS through the server's proxy, the video
  sources panel, `switchOnlineSource`, `proxiedUrl` in `src/features/player/domain/online-proxy.ts`,
  the `onlinestream` source kind in `src/lib/player/types.ts` and the webOS playback plan).
  Nothing starts one now. Removing it touches the player's start-up code
  (`web-playback-plan.web.ts`), which needs its own step and a TV test.
- The `onlinestream` watch history kind the server may send, and the server's generated types.

## TODO to bring it back

1. Decide whether online streaming comes back (server #136).
2. Create `src/features/onlinestream/`: `application/ports.ts` implementing `OnlineStreaming`
   from `contracts/`, its `infrastructure/` on `@/api`, a provider in `src/composition/providers/`,
   and the episode list and manual match in `presentation/`.
3. Bring back the Online tab (`tv-anime-entry-screen.tsx`, `AnimeEntryView`), the
   Continue watching choice (`use-anime-library-collection.ts`), `playOnlineStreamEpisode` in
   `src/lib/player/playback-coordinator.ts` and `useStartOnlineStreamPlayback` in the player.
4. Delete this folder.

## The old code

Git tag [`before-parking`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking), and the last commit that had it,
[`58a1702`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702):

- `src/components/features/onlinestream/` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/features/onlinestream), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/features/onlinestream))
- `src/components/tv/tv-onlinestream-manual-match-drawer.tsx` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/components/tv/tv-onlinestream-manual-match-drawer.tsx), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/components/tv/tv-onlinestream-manual-match-drawer.tsx))
- `src/api/hooks/onlinestream.hooks.ts` ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking/src/api/hooks/onlinestream.hooks.ts), [last version](https://github.com/YTvictorworld/garceslab-anime-tv/tree/58a1702/src/api/hooks/onlinestream.hooks.ts))
- At the same commit: `useListOnlinestreamProviderExtensions` in `src/api/hooks/extensions.hooks.ts`,
  `playOnlineStreamEpisode` in `src/lib/player/playback-coordinator.ts`,
  `useStartOnlineStreamPlayback` in `src/features/player/application/playback-session.ts`, the
  Online tab in `src/features/anime-entry/presentation/tv-anime-entry-screen.tsx` and
  `src/components/features/media/anime-entry-screen.tsx`.
