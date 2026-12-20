# src/features

One folder per feature: something the user does or sees (the player, profiles, search...).
A change to a feature touches only its folder.

```
src/features/<name>/
  index.ts          the only way in from outside: re-exports contracts/, the screens and
                    presentation/public.ts
  contracts/        types and hooks other features may use
  domain/           plain TypeScript, no React or API
  application/      use cases, data hooks, and the ports they need (ports.ts), read from
                    the feature's own React context (ports-context.ts)
  infrastructure/   implements the ports with the API, WebSocket or storage
  presentation/     screens, TV controls, screen hooks; public.ts for other features
```

- Other code imports a feature only through its root: `@/features/<name>`.
- Inside a feature, use relative paths; they never leave the feature's folder.
- A feature doesn't wire its own `infrastructure/`: `src/composition/providers/` does, by
  putting it in the feature's context (see [src/composition](../composition/README.md)).

Features move here one by one during the refactor (#60); the first were `episode-tags`, `search`,
the start of `my-lists`, `tv-updates`, `seasons`, `profiles`, `player`, the start of
`direct-play` and the start of `stream-start`. See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
