# src/features

One folder per feature: something the user does or sees (the player, profiles, search...).
A change to a feature touches only its folder.

```
src/features/<name>/
  index.ts          the only way in from outside: re-exports contracts/ and the screens
  contracts/        types and hooks other features may use
  domain/           plain TypeScript, no React or API
  application/      use cases, and the ports they need (ports.ts)
  infrastructure/   implements the ports with the API, WebSocket or storage
  presentation/     screens, TV controls, screen hooks
```

- Other code imports a feature only through its root: `@/features/<name>`.
- Inside a feature, use relative paths; they never leave the feature's folder.

Features move here one by one during the refactor (#60); the first is `episode-tags`. See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
