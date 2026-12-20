# Unused features are parked: Nakama, manga, online streaming, downloads, offline mode (#122)

Date: 2026-12
Files: `src/parked/`, `src/api/hooks/nakama.hooks.ts`, `docs/architecture/overview.md`, `AGENTS.md`

## 2026-12 (parking, refactor step T-11)

Following the refactor plan (decided on 2026-12-09), features Garceslab Anime doesn't use leave
the app as switched-off skeletons in `src/parked/<name>/`: a `contracts/` folder with the
interface a future implementation has to meet, and a `README.md` with what the feature did, a
TODO list and links to the old code (git tag `before-parking`, and the last commit that had it).

- **Nakama** (watch together): the server's hooks (`src/api/hooks/nakama.hooks.ts`), which no
  screen used, are deleted; `src/parked/nakama/`.
