# Architecture overview (the refactor's target)
<!-- summary: Where the TV app's code is going in the refactor (features, shared, platform, composition), the rules between them, and how unused features are parked -->

The refactor (#60) reorganises the TV app step by step. Nothing changes for people using the
app. This page is the short version of where the code is going; the folder rules that CI
checks are in [Folder rules (ESLint)](folder-rules.md).

Today most code still lives in `src/lib`, `src/components` and `app/`. The new folders
`src/features`, `src/shared`, `src/platform` and `src/composition` exist (step T-06), each with a
`README.md` that says what goes in it, but they are still empty: the refactor fills them one
feature at a time. Until a feature has moved, new code follows the current layout of the area
it touches.

## Where things go

```
app/                    Expo Router: thin routes that only import a screen
src/
  composition/          start-up: providers, React Query, the connection to the server
  platform/             where the app runs: webOS, Tizen and native (Luna, remote keys,
                        spatial navigation, react-native overrides and stubs)
  shared/               generic UI (buttons, focus, TV sizes), utils, logger
  api/                  HTTP and WebSocket client; generated/ is never edited by hand
  features/<name>/      one folder per feature: player, profiles, search, settings...
    index.ts            the only way in from outside: re-exports contracts/ and the screens
    contracts/          types and hooks other features may use
    domain/             plain TypeScript, no React or API: tracks, resume, chapters...
    application/        use cases, and the ports they need (ports.ts)
    infrastructure/     implements the ports with the API, WebSocket or storage
    presentation/       screens, TV controls, screen hooks
  parked/<name>/        switched-off features (see below)
modules/                native Expo modules (Kotlin/Swift); they stay where they are
```

- **A feature** is something the user does or sees (the player, profiles, search). Its code
  lives in one folder, so a change to it touches one place.
- **`shared/`** is code any feature can use that knows nothing about features.
- **`platform/`** is the environment the app runs in, not a feature. The native modules of
  `modules/` (for example the mpv player) are used through a contract here, so the app doesn't
  import them directly and another platform only needs a different adapter.
- **`composition/`** wires everything together at start-up.

## Import paths

Each folder is imported with its `@/` path: `@/features/<name>`, `@/shared/...`,
`@/platform/...` and `@/composition/...` (and `@/parked/...` once something is parked). They all
come from the one `@/*` → `./src/*` path of `tsconfig.json`, which every tool reads:

- TypeScript (`npm run typecheck`);
- Metro, when it builds the app and the webOS bundle (Expo reads `tsconfig.json`'s paths);
- madge (`npm run cycles:check`, through `.madgerc`).

So a new folder under `src/` needs no new path. `tests/folder-aliases.test.ts` locks that
TypeScript and madge resolve the four folders, and that each one has its `README.md`.

## The rules

- Dependencies point inwards: `domain/` knows nothing outside itself (no React, API or
  platform), `application/` builds on `domain/` and declares the ports it needs, and screens
  don't call the API directly (they go through `application/`).
- A feature uses another one only through its root, `@/features/<name>`.
- `shared/` and `platform/` never import a feature.
- Platform suffixes (`.web.ts`, `.native.ts`) stay; Metro picks the right file.

ESLint checks these rules on every pull request; the exact list is in
[Folder rules (ESLint)](folder-rules.md). How to write a refactor PR (no new features, one
thing per file, self-review) is in [CONTRIBUTING.md](../../CONTRIBUTING.md#refactor-rules).

## Parked features

Features this project doesn't use are **parked**: they leave the app, but can come back.

- A parked feature becomes a **switched-off skeleton** in `src/parked/<name>/`: its
  `contracts/` (the interface a future implementation has to meet) and a `README.md` with what
  it did, a TODO list to rebuild it in the new architecture, and links to the old code.
- **The old code is deleted.** Before the first parking PR, a git tag, `before-parking`, marks
  the last commit that still has it; each `README.md` links that tag and the exact old paths.
- Its Expo Router routes are removed, or show a "not available" screen.
- The server keeps its routes (they answer "parked"), so the generated API types don't change.

Parked in the TV app: **downloads**, **offline mode**, **online streaming**, **manga** and
**Nakama**.

The Android, iOS, Android TV, tvOS and Samsung Tizen code is **not** parked: it stays as it
is, but CI doesn't build it. See the [platforms table](../../README.md#platforms).
