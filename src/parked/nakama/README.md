# Nakama (watch together): parked

Parked in Garceslab Anime on 2026-12-20 (refactor step T-11, decided on 2026-12-09; TV issue
#107). The old code is deleted; this folder keeps what a future implementation has to meet.

## What it did

Seanime's Nakama connects several Seanime servers so people can watch together: a host shares
its library, starts a watch party, plays a video for everyone and relays chat messages. The
TV app only had the server's hooks for it (`src/api/hooks/nakama.hooks.ts`): the WebSocket
query, sending a message, reconnecting to the host, removing stale peers, playing a video,
creating, joining and leaving a watch party, the chat, and the rooms. No TV or phone screen
used them.

## What is kept

- `contracts/index.ts`: the `WatchTogether` interface and its types, with the feature's
  own names (no server types).
- The server's generated types (`src/api/generated`), unchanged: the server keeps its Nakama
  routes and answers "parked".
- The library cards still read the server's `nakamaLibraryData` field when a server sends it
  (`src/lib/media-metadata.ts`, `src/lib/continue-watching-order.ts`, the cards): that is the
  anime list's data, not Nakama's client, and it is unchanged.

## TODO to bring it back

1. Decide whether watching together comes back (server issue #142 is an idea, not planned).
2. Create `src/features/nakama/` with `application/ports.ts` implementing `WatchTogether`
   from `contracts/`, its `infrastructure/` on `@/api`, and a provider in
   `src/composition/providers/`.
3. Design the TV screens (watch party, chat) for the remote.
4. Move these contracts into the feature and delete this folder.

## The old code

- Git tag [`before-parking`](https://github.com/YTvictorworld/garceslab-anime-tv/tree/before-parking): `src/api/hooks/nakama.hooks.ts`
  ([at the tag](https://github.com/YTvictorworld/garceslab-anime-tv/blob/before-parking/src/api/hooks/nakama.hooks.ts)).
- Its last version, in the commit before it was deleted:
  [`58a1702`](https://github.com/YTvictorworld/garceslab-anime-tv/blob/58a1702/src/api/hooks/nakama.hooks.ts).
