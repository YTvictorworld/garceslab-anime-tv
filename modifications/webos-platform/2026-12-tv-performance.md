# The TV gets lighter: CPU and memory measurement (#122, refactor step T-13)

Date: 2026-12
Files: `tools/tv-perf.sh`, `tests/tv-perf.test.ts`, `tests/fixtures/tv-perf/snapshot.txt`, `docs/development/testing-on-tv.md`

## 2026-12 (T-13 a: measuring CPU and memory on the TV)

- **`tools/tv-perf.sh`** reads `/proc` on the TV (through `ares-novacom` in developer mode, or
  `ssh`) twice, 3 s apart: the RSS and CPU of the WebAppMgr renderer that runs the app (the GA
  Test app by default), and the TV's free and available memory and swap in use; at rest and,
  with `--action`, while doing something with the remote. Tab-separated results for the PR.
- No baseline is measured yet: the maintainer runs it on GA Test (how, in
  `docs/development/testing-on-tv.md`, "Measuring CPU and memory").
- Tests parse a saved snapshot and run the command on the computer itself, never on a TV.
