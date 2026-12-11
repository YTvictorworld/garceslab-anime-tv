<!--
Title: start it with "(WIP)" and keep the PR as a draft until EVERY box below is ticked and
CI is green. The "PR ready (WIP rule)" check enforces this (see CONTRIBUTING.md).
After "(WIP)", the title is a Conventional Commit, e.g. "fix(scope): what it fixes": PRs are
squash-merged and the title becomes the commit on main. Write what people using the app notice,
in everyday words ("perf(player): episodes start playing faster"), not how it's implemented.
For a box that doesn't apply, write "n/a" next to it and tick it.
No LG TV to test a UI behaviour change on? Add the `needs-tv-test` label, tick "Not tested on a
real TV" and list below what to check (see "Testing on a real TV" in CONTRIBUTING.md).
-->

Closes #
<!-- Closes #N — for partial work, link a sub-issue (`Closes #<sub-issue>`, see CONTRIBUTING.md). -->

## Summary

What does this change, and why?

## How it was tested

Commands you ran, and what you checked by hand (desktop Chromium at 1920×1080, a webOS TV, model and webOS version).

## Self-review

<!-- Before pushing, review your own diff against the base branch (see "Self-review before pushing" in CONTRIBUTING.md). -->

- **Found:** what you suspected while reviewing your diff ("nothing": say what you looked at).
- **Reproduced and fixed:** each real bug, how you reproduced it and its regression test.
- **Dismissed:** what you couldn't reproduce, and why.
- **Feature roots:** for each feature touched, its root (`index.ts`) re-exports only `contracts/`, screens and `presentation/public.ts` ("n/a" if no feature is touched).

## Screenshots (UI changes, 1920×1080)

| Before | After |
|---|---|
| | |

## Real-TV test (UI behaviour changes not tested on a TV; delete this section otherwise)

<!-- To notify the maintainer, replace `@YTvictorworld` below with a real mention (same text without the backticks). -->
`@YTvictorworld`, could you test this on a real LG webOS TV? What to check (steps, screens, expected result):

1.

## Checklist

- [ ] Linked issue: `Closes #N` above.
- [ ] PR title is a Conventional Commit (`type(scope): description`, imperative, English); it becomes the squash commit on `main`. The description says what people using the app notice, in everyday words: no function, file or module names, no jargon (see "Titles people understand" in CONTRIBUTING.md).
- [ ] Tests added or updated in `tests/`: a regression test that fails before a bug fix and passes after it, or tests that lock a new feature's behaviour.
- [ ] `npm test` passes.
- [ ] `npm run typecheck` and `npm run cycles:check` pass (no type errors, no import cycles).
- [ ] `npm run build:webos` builds the `.ipk`.
- [ ] UI changes: BEFORE and AFTER screenshots at 1920×1080 attached, and saved in `docs/images/` if they document a feature.
- [ ] Changes UI behaviour on the TV (layout, focus/remote navigation, player, playback); tick the one of the two boxes below that applies and write "n/a" on the other; if the PR doesn't change UI behaviour, write "n/a" on all three and tick them:
  - [ ] Tested on a real LG webOS TV (model/webOS version: …).
  - [ ] Not tested on a real TV: `needs-tv-test` label added and `@YTvictorworld` mentioned in "Real-TV test" above to ask for a test.
- [ ] Docs updated in `./docs` (a new page: its two-line header and `npm run docs:index`; `webos/README.md` if webOS behaviour changed).
- [ ] `npm run lint` passes (folder rules; no new line in `tools/eslint-legacy-exceptions.txt`).
- [ ] No secrets or private data (IPs, server URLs, tokens, emails, real names) in code, commits or screenshots.
- [ ] If the change modifies code that comes from Seanime Tenji: a file in `modifications/<topic>/` describes it and the `MODIFICATIONS.md` index is regenerated (`npm run modifications:index`, see `modifications/README.md`).
- [ ] Self-review done (see the Self-review section): every suspected bug reproduced before fixing it, the rest dismissed with a reason, and the checks' real exit codes read before pushing.
