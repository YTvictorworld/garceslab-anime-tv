# src/shared

Code any feature may use that knows nothing about features: generic UI (buttons, focus, TV
sizes, lists and images), utils and the logger. Imported as `@/shared/...`.

- It never imports a feature (`@/features/...`) or a parked module (`@/parked/...`).
- Relative paths stay inside `src/shared/`.

Code moves here during the refactor (#60); so far `utils/request-limit.ts`,
`utils/server-errors.ts` (the server's error fields, and the filter that keeps service names out
of messages) and `ui/tv-lazy-image.tsx` (TV card images that load only near the screen, T-13 c). See the
[architecture overview](../../docs/architecture/overview.md) and the
[folder rules](../../docs/architecture/folder-rules.md) that ESLint checks.
