# src/composition

Start-up: what wires the app together. Providers, React Query, the connection to the server,
the tab navigation, and each feature's provider that creates its use cases. Imported as
`@/composition/...`.

- It may import any feature (through its root, `@/features/<name>`), `src/shared`,
  `src/platform` and `src/parked` (the only one of the new folders that may import it).
- Relative paths stay inside `src/composition/`.

Empty for now: code moves here during the refactor (#60). See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
