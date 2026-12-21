# Folder rules (ESLint)
<!-- summary: The folder rules of the refactor that ESLint checks (`npm run lint`): which folder may import which, and the list of inherited exceptions that can only shrink -->

The refactor (#60) moves the TV app into features with layers:

```
src/composition/        start-up: providers, React Query, the connection to the server
  providers/            the one place that plugs a feature's infrastructure/ into its ports
  tabs/                 the tab structure
src/platform/           where the app runs: webOS, Tizen, native
src/shared/             generic UI, utils, logger
src/features/<name>/
  index.ts              the only way in from outside: re-exports contracts/, the screens and
                        presentation/public.ts
  contracts/            types and hooks other features may use
  domain/               plain TypeScript: tracks, resume, chapters...
  application/          use cases and data hooks, with ports.ts (and ports-context.ts)
  infrastructure/       implements the ports with the API, WebSocket or storage
  presentation/         screens, TV controls, screen hooks; public.ts for other features
```

How a feature's `infrastructure/` is wired in (refactor plan, option (b)): `application/ports.ts`
declares what the feature needs as plain functions, and its data hooks read the implementation
from the feature's own React context (`application/ports-context.ts`); `infrastructure/`
implements the port with `@/api`; and `src/composition/providers/` puts that implementation in
the context. So `infrastructure/` and `src/platform/` are the cables, `composition/providers/`
is the electrical panel, and the features only declare what they need
([`src/composition/README.md`](../../src/composition/README.md)).

`npm run lint` runs ESLint with only these rules (no style rules) over `app/` and `src/`, then
checks the list of inherited exceptions. CI runs it on every pull request (*Tests and webOS
.ipk* job).

## The rules

Each rule has an id, shown in the error as `layers/<id>`.

| Rule | Files | What fails |
|---|---|---|
| `feature-root` | `app/`, `src/` (except `src/composition/providers/`) | `@/features/<name>/...`: another feature is imported only through its root, `@/features/<name>`. Inside a feature, use relative paths. The rest of `src/composition/` (for example `tabs/`) follows it too. |
| `providers-imports` | `src/composition/providers/` | `@/features/<name>/...` other than `infrastructure/` and `application/`: the providers are the only place that imports those two, to plug the implementation into the port; anything else of a feature comes through its root |
| `shared-imports` | `src/shared/`, `src/platform/` | `@/features` (shared code never knows a feature) and `@/parked` |
| `feature-index-imports` | `src/features/<name>/` (the files at its root: `index.ts`) | `@/api`, `@/platform`, `@/parked`, and `domain/`, `application/`, `infrastructure/`: the root only re-exports `contracts/`, the screens of `presentation/` and `presentation/public.ts` (the components other features use) |
| `domain-imports` | `src/features/*/domain/` | React, React Native, Expo, `@/api`, `@/platform`, `@/parked`, and the outer layers (`application/`, `contracts/`, `infrastructure/`, `presentation/`) |
| `application-imports` | `src/features/*/application/` | React Native, `@/api`, `@/platform`, `@/parked`, `infrastructure/`. React and React Query are fine: the data hooks live here and reach the server through `ports.ts` |
| `contracts-imports` | `src/features/*/contracts/` | `infrastructure/`, `presentation/`, `@/api`, `@/platform`, `@/parked` |
| `presentation-imports` | `src/features/*/presentation/` | `@/api`, `infrastructure/`, `@/parked` |
| `infrastructure-imports` | `src/features/*/infrastructure/` | `presentation/`, `@/parked`, and `application/` other than `application/ports.ts` (the port it implements). `@/api` and its own `domain/` are fine |
| `native-modules` | `app/`, `src/` (except `src/platform/`) | `expo-mpv-player`: the native modules of `modules/` are used through their contract in `src/platform/`, today the video player, `@/platform/player` (T-08 g) |
| `relative-escape` | `src/features/<name>/`, `src/shared/`, `src/platform/`, `src/composition/` | a relative path (`../..`) that leaves that folder: use its `@/` path, so the rules above see it |

**A review rule next to `feature-index-imports`:** a feature's `index.ts` re-exports only
`contracts/`, its screens and `presentation/public.ts`. ESLint checks the folders it may not
import, but not which `presentation/` files it re-exports, because screens have no fixed name.
So this part is checked by hand in every PR's self-review
([CONTRIBUTING.md](../../CONTRIBUTING.md#self-review-before-pushing)). Most screens are named
`*-screen.tsx`, so it could be automated later once every screen follows that name.

The first ten are ESLint's `no-restricted-imports`, registered once per rule so their options
don't replace each other when a file matches several. `relative-escape` is a small rule of our
own. All of them are in `tools/eslint-layers.mjs`; `eslint.config.mjs` only loads them.

The target folders exist since step T-06 and fill up as code moves in (the first feature,
`episode-tags`, in T-07; see the [status](overview.md#status)); the rules apply to each file as
it moves. Code outside them (`src/lib`,
`src/components`...) is only checked by `feature-root`.

Limits: the rules see `import`, `export ... from` and `import("...")` with a fixed path, not
`require()`. `eslint-disable` comments are ignored on purpose (they show as warnings, hidden by
`--quiet`): an exception goes in the list below.

## Inherited exceptions

`tools/eslint-legacy-exceptions.txt` lists code that already broke a rule when the rules were
added, one `<rule> <file>` per line. That file skips that rule. The list **can only shrink**:

- `npm run lint` fails when a listed file no longer breaks its rule, or no longer exists: delete
  the line;
- on a pull request, CI fails if the list has a line that the base branch's list doesn't have
  (`node tools/eslint-exceptions-check.mjs --base <ref>`);
- code that moves into the new folders keeps no exception: fix it while moving it.

It started empty: no file broke a rule when they were added.

## Tests

`tests/eslint-layers.test.ts` lints the fixtures in `tests/fixtures/eslint-layers/` with
ESLint's Node API. Each fixture says where it would live (`// path:`) and which rule must fail
(`// expect:`), or `none`. Every rule has a fixture that breaks it and one in its folder that
passes. The tests also cover the exceptions (one skips only its rule and file), stale entries,
and the "only shrinks" check against a scratch git repository.

To add a rule: add it to `LAYER_RULES` in `tools/eslint-layers.mjs`, add a failing and a
passing fixture, and a line to the table above.
