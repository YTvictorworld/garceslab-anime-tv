# src/composition

Start-up: what wires the app together. Imported as `@/composition/...`.

```
src/composition/
  providers/   plugs each feature into what is outside it: its infrastructure/ (the server
               through @/api, or third parties such as TorBox's CDN) and src/platform/
               (player, webOS remote, logger, storage). One provider per feature.
  tabs/        the tab structure: how the tabs are mounted (and, later, frozen), T-13 b
  README.md
```

**The rule, in plain words:** a feature's `infrastructure/` and `src/platform/` are the
**cables** (they know how to talk to the outside); `composition/providers/` is the **electrical
panel** (it decides which cable goes to which feature); the features only **declare what they
need** (the ports in their `application/ports.ts`).

How a feature gets its data, step by step (for example episode tags):

1. `application/ports.ts` declares the port as plain functions, e.g.
   `fetchEpisodeTags(mediaId)`, with no React Query.
2. `application/ports-context.ts` is the feature's own React context for that port, and the
   data hooks of `application/` (`useEpisodeTags`) use React Query with the port they read
   from it.
3. `infrastructure/` implements the port with `@/api` and translates the server's generated
   types into the feature's `domain/` types, so a change on the server fails `tsc` right there.
4. `providers/<feature>-provider.tsx` puts that implementation in the feature's context; the
   app mounts it with the other providers. A test passes a fake port instead.

What may import what (checked by ESLint, `npm run lint`):

- **`providers/`** is the only place that imports a feature's `infrastructure/` and
  `application/` (`@/features/<name>/infrastructure/...`, `@/features/<name>/application/...`),
  besides its root. Nothing else inside a feature (`domain/`, `presentation/`...).
- **The rest of `src/composition/`** (for example `tabs/`) imports a feature only through its
  root, `@/features/<name>`. The connections between features (for example, from search to the
  anime page) live in `src/composition/` too.
- It may also import `src/shared`, `src/platform` and `src/parked` (the only one of the new
  folders that may import parked modules).
- Relative paths stay inside `src/composition/`.

The providers are `providers/episode-tags-provider.tsx`, `providers/my-lists-provider.tsx`,
`providers/search-provider.tsx` (which also opens the anime page from a search result),
`providers/tv-updates-provider.tsx` (which also says whether this build shows update UI),
`providers/profiles-provider.tsx` (which also connects the profile screens to the player: ending
its kept stream loading the profile's player preferences)
`providers/player-provider.tsx` (the player's server events and queries) and
`providers/seasons-provider.tsx` (which also hands the seasons row the app's React Query cache,
where the anime page's Details tab keeps its entry), mounted
in `app/_layout.tsx` with the app's other providers. Code moves here during the refactor (#60). See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
