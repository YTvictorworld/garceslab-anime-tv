# The refactor's rules, self-review before pushing, and the platforms table (#89)

Date: 2026-12
Files: `CONTRIBUTING.md`, `AGENTS.md`, `README.md`, `.github/pull_request_template.md`, `.github/scripts/pr-ready.sh`, `.github/scripts/pr-ready_test.sh`, `docs/architecture/overview.md`, `docs/README.md`

## 2026-12 (refactor rules and self-review)

- **Where code goes and the refactor rules** (`CONTRIBUTING.md`, `AGENTS.md`): the target
  folders (`src/features`, `src/shared`, `src/platform`, `src/composition`), the dependency
  rule that ESLint checks (linked, not copied), "a refactor PR adds no features and changes no
  behaviour", the guide "a file does one thing; if it does several, split it" (no line
  limit), and native modules used through a contract in `src/platform/`.
- **Self-review before pushing** (`CONTRIBUTING.md`, `AGENTS.md`): the author reviews their
  own diff, reproduces each suspected bug before fixing it, fixes the real ones with a
  regression test, dismisses the rest with a reason and reads the checks' real exit codes. The
  PR template has a "Self-review" section and a *Self-review done* box, which the PR ready
  check counts like the other boxes (tests in `.github/scripts/pr-ready_test.sh`).
- **No AI attribution lines** (`AGENTS.md`): agents were told to end commits with the
  attribution line their session asks for; now no Co-Authored-By / Generated with lines in
  commits, PRs, issues or comments.
- **Platforms table** (`README.md`): webOS, Tizen, Android, iOS, Android TV and tvOS, where
  their code is, and that only webOS is built by CI and tested on a TV (LG C3).
- Doc in `docs/architecture/overview.md`: the target architecture and how features are parked.
