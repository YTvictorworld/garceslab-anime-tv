# Contributing to Garceslab Anime TV

Thanks for helping! Garceslab Anime TV is the LG webOS app of a small, self-hosted project
derived from Seanime Tenji and Seanime (GPL-3.0). Contributions of any size are welcome, and
**AI-assisted contributions are welcome too**: there are no special rules about using AI tools,
the same checks apply to every change. AI coding agents: read [AGENTS.md](AGENTS.md).

The server and web interface have their own repository and guide:
[garceslab-anime-server](https://github.com/YTvictorworld/garceslab-anime-server/blob/main/CONTRIBUTING.md).

## The rules in short

1. **Every change starts with an Issue.** Describe the bug or the idea first
   ([bug report](https://github.com/YTvictorworld/garceslab-anime-tv/issues/new?template=bug_report.yml),
   [feature request](https://github.com/YTvictorworld/garceslab-anime-tv/issues/new?template=feature_request.yml)).
2. **Then open a Pull Request that references it** with `Closes #N` (or `Fixes #N`,
   `Resolves #N`) in the description.

   If your change covers only part of an issue, don't write `Part of #N` (the PR ready check
   doesn't accept it, and `Closes #N` would close the whole issue too early). Use a
   **sub-issue**: create one under the parent issue for exactly your scope (GitHub → the parent
   issue → Sub-issues → Create sub-issue, or ask a maintainer), and write `Closes #<sub-issue>`
   in the PR. The parent issue closes when all its sub-issues are done.
3. **Every PR adds or updates tests** in `tests/`, including **regression tests**:
   - a **bug fix** includes a test that **fails before the fix and passes after** it;
   - a **feature** includes tests that **lock its behaviour**.
4. **Every PR documents what it changes in [`./docs`](docs/README.md)**: a new doc or an update
   (a new doc goes in a topic folder with a two-line header, see [Docs pages](#docs-pages)). Update
   [webos/README.md](webos/README.md) too when webOS behaviour changes.
5. **A PR is "ready" only when every check below passes.** If even one is failing or missing,
   the title starts with **`(WIP)`** and the PR stays a **draft**.
6. **A PR that changes UI behaviour is tested on a real LG TV before it is merged.** No TV?
   Label it `needs-tv-test` and ask for a test ([Testing on a real TV](#testing-on-a-real-tv)).
7. **The PR title is a Conventional Commit** (`type(scope): description`). PRs are
   **squash-merged**, and the title becomes the commit on `main` ([Merging](#merging-squash-only)).
   Its description says, in everyday words, what people using the app notice
   ([Titles people understand](#titles-people-understand)).
8. **Review your own change before you push it.** Reproduce each problem you suspect before
   fixing it, and write what you found, fixed and dismissed in the PR's "Self-review" section
   ([Self-review before pushing](#self-review-before-pushing)).
9. **Code goes where the refactor says, and a refactor PR changes no behaviour**
   ([Where code goes](#where-code-goes) and [Refactor rules](#refactor-rules)).

## When a PR is ready

The [pull request template](.github/pull_request_template.md) has this checklist. Tick every
box; for one that doesn't apply (e.g. screenshots for a change without UI), write "n/a" next to
it and tick it.

- [ ] **Linked issue:** `Closes #N` in the description.
- [ ] **PR title** is a Conventional Commit (`type(scope): description`); it becomes the
      squash commit on `main` (see [Merging](#merging-squash-only)). The description says
      what people using the app notice, in everyday words, with no code names or jargon
      ([Titles people understand](#titles-people-understand)).
- [ ] **Tests:** added or updated, with a regression test for a bug fix and tests that lock the
      behaviour of a feature.
- [ ] `npm test` passes.
- [ ] `npm run typecheck` (`tsc --noEmit -p .`) and `npm run cycles:check` (no import cycles)
      pass.
- [ ] `npm run build:webos` builds the `.ipk`.
- [ ] **UI changes:** BEFORE and AFTER screenshots at **1920×1080** attached to the PR, and
      saved under `docs/images/` when they document a feature. Screenshots contain **no
      private data** (see below).
- [ ] **UI behaviour changes:** tested on a real LG webOS TV (model/webOS version), **or** not
      tested: `needs-tv-test` label added and the maintainer asked to test
      ([Testing on a real TV](#testing-on-a-real-tv)). Tick the one that applies and write
      "n/a" on the other.
- [ ] **Docs** updated in `./docs` (a new page: its two-line header and `npm run docs:index`;
      see [Docs pages](#docs-pages)).
- [ ] `npm run lint` passes (the folder rules, [docs/architecture/folder-rules.md](docs/architecture/folder-rules.md)).
- [ ] **No secrets or private data** (IP addresses, server URLs, tokens, passwords, emails,
      real names) in code, commits or images.
- [ ] **Modifications:** if the change modifies code that comes from Seanime Tenji, a file in
      `modifications/<topic>/` describes it and the index in `MODIFICATIONS.md` is regenerated
      (`npm run modifications:index`; see [modifications/README.md](modifications/README.md)).
- [ ] **Self-review done:** you reviewed your own diff before pushing, and the PR's
      "Self-review" section says what you found, what you reproduced and fixed, and what you
      dismissed and why ([Self-review before pushing](#self-review-before-pushing)).

### The "(WIP)" check

The **PR ready (WIP rule)** workflow ([`.github/workflows/pr-ready.yml`](.github/workflows/pr-ready.yml))
runs on every PR and every edit of its title or description. If the title does **not** start
with `(WIP)` and any of these is true, it fails and labels the PR `wip`:

- no linked issue in the description (`Closes|Fixes|Resolves #N`);
- the title is not a Conventional Commit (`type(scope): description`, see
  [Merging](#merging-squash-only)), or has `(WIP)` anywhere but at the start;
- a checklist box is not ticked (*Self-review done* included);
- a required CI job (*Tests and webOS .ipk*, *Secrets (gitleaks)*) failed or hasn't finished.

While the PR has the **`needs-tv-test`** label the check also fails, with *"Waiting for a
real-TV test: remove needs-tv-test after testing"*, so it can't be merged; that alone doesn't
need `(WIP)` or the `wip` label (the PR can be ready for review). Adding or removing a label
re-runs the check.

With a `(WIP)` title it passes and lists what is still missing. When everything is green,
remove `(WIP)` and mark the PR ready for review. The rule is in
[`.github/scripts/pr-ready.sh`](.github/scripts/pr-ready.sh), with tests in `pr-ready_test.sh`
(`bash .github/scripts/pr-ready_test.sh`).

## Self-review before pushing

Before you push to a pull request (the first push and every later one), read your own diff
against the base branch (for example `git diff main...HEAD`) and look for bugs: wrong logic, missed cases,
broken links, things the PR says it does but doesn't. Then:

1. **Check that each suspected bug is real by reproducing it**: best with a test that fails;
   if that isn't possible, with a concrete command or run that shows it.
2. **Fix the real ones**, each with its regression test (the one that failed before and passes
   after).
3. **Dismiss the ones you couldn't reproduce**, and say so briefly in the PR description.
4. **Don't push** until the review is done and the checks pass. Look at each command's real
   exit code (`echo $?`), not at a summary or a cut-off output.

Also check, by hand (no ESLint rule covers it):

- [ ] **Feature roots:** for each feature touched, its root (`index.ts`) re-exports only
      `contracts/`, screens and `presentation/public.ts`
      ([why it isn't automated](docs/architecture/folder-rules.md#the-rules)).

The PR description has a **"Self-review"** section with three parts: what you found, what you
reproduced and fixed, and what you dismissed and why. "Nothing found" is a valid answer; say
what you looked at. Tick the *Self-review done* box only after doing it.

Why: a review finds suspicions, and not all of them are real. Asking for a reproduction avoids
"fixes" for bugs that don't exist, and writing down what was dismissed shows the reviewer what
was looked at. This applies to everyone, and in particular to AI coding agents.

## Testing on a real TV

Desktop Chromium is not a TV. A PR that **changes UI behaviour** (anything the TV user sees or
does: layout, focus and remote navigation, Back, the player, playback, subtitles) must be tried
on a real **LG webOS TV** before it is merged. Screenshots alone aren't enough for focus,
remote or player behaviour.

**If you have a TV,** test it (the checklist in [docs/development/testing-on-tv.md](docs/development/testing-on-tv.md))
and write the model and webOS version in the PR's "Tested on a real LG webOS TV" box.

**If you don't have a TV:**

1. Say so in the PR and add the **`needs-tv-test`** label.
2. Tick *"Not tested on a real TV"* in the template (and "n/a" on *"Tested on a real LG webOS
   TV"*).
3. Mention the maintainer, **@YTvictorworld** (currently the only one who can test on a TV),
   in the PR description and ask for a TV test, with what to check: the steps, the screens and
   the expected result. The template writes the handle in backticks so that opening a PR doesn't notify anyone; remove the backticks to send the mention.

**PRs with `needs-tv-test` are tested on the TV in the GA Test app**
(`app.garceslab.anime.test`), which CI builds as a workflow artifact (`ga-test-pr<N>-<sha7>`,
see [docs/development/testing-on-tv.md](docs/development/testing-on-tv.md#the-ga-test-app)); **never install a PR
build over the main app** (`app.seanime.tenji`).

Whoever tests on the TV comments the result on the PR (device and webOS version, what was
checked, photos or videos if useful), then **replaces `needs-tv-test` with `tv-tested`**. A PR
with `needs-tv-test` can be ready for review, but it **must not be merged**: the *PR ready
(WIP rule)* check fails until the label is gone.

AI agents without access to a TV always follow these steps for a UI behaviour change.

## Setting up

You need **Node.js** 22.13 or newer (or 24.3+) and npm.

```sh
npm ci            # if it fails with ETARGET: npm install --no-save expo@58.0.15
```

## Running the checks

```sh
npm test                # node:test unit tests in tests/ (a few seconds)
npm run typecheck       # tsc --noEmit -p .
npm run cycles:check    # no import cycles (madge)
npm run build:webos     # writes dist/webos/app.seanime.tenji_<version>_all.ipk (2-3 minutes)
npm run docs:check      # the tables of docs/README.md match the pages (npm run docs:index fixes them)
npm run links:check     # relative links in the Markdown files point to files that exist
```

CI ([`.github/workflows/webos.yml`](.github/workflows/webos.yml)) runs the tests, the typecheck,
the import-cycle check and the build on every pull request ([docs/development/code-checks.md](docs/development/code-checks.md)). Unit tests import pure modules (no react-native imports) straight from
`src/`; put the logic you want to test in such a module.

## Docs pages

The pages of [`docs/`](docs/README.md) are grouped in topic folders (`docs/<topic>/<page>.md`,
English names in lower case with hyphens); screenshots go in `docs/images/`. Each page starts
with a two-line header, its title and a one-line summary:

```markdown
# Seasons on the anime page
<!-- summary: The seasons row on the anime page: seasons, movies and OVAs of a franchise -->
```

The tables in `docs/README.md` are generated from these headers: after adding, moving or
retitling a page, run `npm run docs:index` and commit the result, and `npm run links:check` to
find links that point nowhere. CI runs `npm run docs:check` and `npm run links:check`. Details:
[Adding or moving a page](docs/README.md#adding-or-moving-a-page).

## Trying it out

```sh
npm run dev:webos       # dev server on http://localhost:8083
npm run serve:webos     # serves the built app (dist/webos/app) on http://localhost:8090
```

Open it in Chromium at **1920×1080**; arrow keys, Enter and Escape act as the remote. Point it
at a **throwaway local server** with made-up profiles, never someone's real server. Installing
on a TV: [docs/getting-started/building-webos.md](docs/getting-started/building-webos.md).

The same codebase still builds the Android, iOS, Android TV and tvOS apps of Seanime Tenji
(`npx expo run:android`, `npm run dev:ios`); this project only maintains and tests the webOS
build. Don't change the other platforms' behaviour unless the issue asks for it.

## Screenshots

- Take BEFORE (base branch) and AFTER (your branch) at 1920×1080 against the same throwaway
  server and data; [AGENTS.md](AGENTS.md#before-and-after-screenshots) shows how with headless
  Chromium.
- Check every image before you commit it: no real names, IP addresses, server URLs, emails,
  tokens, time zones or file paths with user names. Anime covers and banners from AniList are
  fine; don't add fan art.
- Save them as WebP (or compressed PNG), at most about 1600 px wide, without metadata, e.g.
  `magick shot.png -strip -resize '1600x1600>' -quality 78 docs/images/shot.webp`.

## Where code goes

The app is being reorganised (the refactor, #60) into these folders; the short tour is
[docs/architecture/overview.md](docs/architecture/overview.md):

- **`src/features/<name>/`**: one folder per feature (the player, profiles, search...). Other
  code uses a feature only through its root, `@/features/<name>` (its `index.ts`). Inside, the
  layers `domain/`, `application/`, `contracts/`, `infrastructure/` and `presentation/`.
- **`src/shared/`**: generic UI, utils and the logger, which any feature may use. It never
  imports a feature.
- **`src/platform/`**: where the app runs (webOS, Tizen, native): remote keys, focus, Luna,
  react-native overrides and stubs. It never imports a feature.
- **`src/composition/`**: start-up, wiring everything together (providers, React Query, the
  connection to the server). Its `providers/` is the only place that plugs a feature's
  `infrastructure/` into the ports the feature declares; its `tabs/` hold the tab structure.
- **`app/`**: Expo Router routes, kept thin: they only import a feature's screen.

**Which folder may import which** is the dependency rule, and ESLint checks it (`npm run lint`):
the full list is in [docs/architecture/folder-rules.md](docs/architecture/folder-rules.md).
Don't work around it; if a rule is in your way, ask in the issue. Until a feature has moved,
its code stays in `src/lib`, `src/components` and `app/`; follow the layout of the area you
touch.

**Native modules** (`modules/`, for example the mpv player) are used through a contract in
`src/platform/`, not imported directly, so a future phone or desktop version only needs a
different adapter. Code that already imports them directly moves to the contract during the
refactor; new code doesn't add direct imports.

**A file does one thing; if it does several, split it.** There is no line limit and no check
for it: it is a guide for the author and the reviewer.

## Refactor rules

A refactor PR (one step of #60) follows the rules above, and also:

- **It adds no features and changes no behaviour.** What people using the app see and do is
  the same before and after; the title says so in plain words ("nothing changes for you"). A
  bug found while moving code gets its own issue and PR.
- **One small step per PR**, a sub-issue of #60 with `Closes #<sub-issue>`.
- **Move first, change little:** move files with `git mv` and change in them only what the
  move needs (mostly imports); rewrites go in a later PR. PRs are squash-merged, so git only
  sees the move as a rename (and `git log --follow` and `git blame` keep following the file)
  when the moved file stays mostly the same. Inside the PR, a commit with the `git mv` and
  another with the import changes make the review easier.
- **Parked features** are not moved: they become a switched-off skeleton and their old code is
  deleted ([Parked features](docs/architecture/overview.md#parked-features)).
- Code that moves into the new folders leaves no exception behind in
  `tools/eslint-legacy-exceptions.txt` ([inherited exceptions](docs/architecture/folder-rules.md#inherited-exceptions)).
- If it touches the player, direct play or navigation, it gets the `needs-tv-test` label like
  any other UI behaviour change ([Testing on a real TV](#testing-on-a-real-tv)).

## Commits and branches

- Branch from `main`: `feature/<name>`, `fix/<name>` or `docs/<name>`.
- Commits inside a pull request can be anything: small, messy, "WIP". Only the **PR title**
  ends up on `main` (see [Merging](#merging-squash-only)). Explain the why in the PR
  description; it stays linked from the commit on `main`.
- Never commit secrets, server addresses, logs (`debug-logs/`) or fixtures with real user data.
  CI runs gitleaks on the whole history.

## Merging (squash only)

Pull requests are merged with **squash merge** only; merge commits and rebase merges are
disabled in the repository settings. When a PR is merged:

- its commits become **one commit on `main`**: one PR = one commit;
- that commit's **title is the PR title**, with ` (#N)` appended by GitHub, and its body is the
  list of the PR's commit messages;
- the PR's branch is **deleted automatically**;
- `Closes #N` in the PR description still closes the issue.

So **the PR title must be a [Conventional Commit](https://www.conventionalcommits.org/)**, in
English, in the imperative, and without `(WIP)` by the time it is merged (a PR whose title
starts with `(WIP)` isn't ready, and `(WIP)` anywhere else in the title fails the check):

```
type(scope): description
```

- `type` is one of `feat`, `fix`, `docs`, `test`, `ci`, `build`, `chore`, `refactor`, `perf`,
  `style`, `revert`, `deps`; add `!` before the `:` for a breaking change (`feat(api)!: …`).
- `(scope)` is optional: the area it touches, e.g. `fix(webos): …`.
- Examples: `feat(tv): seasons tabs on the anime page`, `docs: explain the squash-merge policy`.
  Dependabot's titles (`chore(deps): bump …`, `build(deps-dev): bump …`) already fit.

The *PR ready (WIP rule)* check fails when the title doesn't have this form, and lists it as
still missing while the title starts with `(WIP)`.

Because only the title reaches `main`, the commits inside the PR can be small or messy. To bring
in changes from `main` or to fix a conflict, **merging `main` into your branch is fine**: there
is no need to rebase or force-push.

### Titles people understand

The title is also what people read to know what changed: the nightly builds `changes.json`
from the PR titles ([Releasing](docs/releases/releasing.md)), and that list is shown to users in the
TV's "new version" banner and in the release notes.
So the description says **what the person using the app notices**, not how it is
implemented:

- Use everyday words. It must make sense without reading the code or the issue.
- No function, file or module names, and no internal jargon ("completion saves", "cluster
  header", "paced reads", "lane", "RTD3", ...).
- `ci`, `test`, `build`, `refactor` and `docs` PRs use plain words too (the nightly marks
  them `internal`, so they aren't in the list users see).
- The PR description can be as technical as needed; the title is the short summary.

Examples (hard to understand → clear):

- `fix(player): retry failed episode completion saves until the server confirms them`
  → `fix(player): finished episodes are always marked as watched, even if saving fails the first time`
- `perf(player): start direct play without waiting on paced header, subtitle and font reads`
  → `perf(player): episodes start playing faster`
- `fix(autoselect): rank preferred subtitle languages and count only text tracks`
  → `fix(autoselect): prefer releases that really have subtitles in your language`

The *PR ready* check only checks the format; whether the title is clear is up to you and the
reviewer.

## License and notices

Garceslab Anime TV is derived from Seanime Tenji (© AlkindiX and contributors) and Seanime
(© 5rahim and contributors) and is not our property. Keep every existing copyright and license
notice; the native modules in [LICENSES.md](LICENSES.md) stay under the MPL-2.0, and a file you
change in one of them is added to the "Modified MPL-2.0 files" table of
[MODIFICATIONS.md](MODIFICATIONS.md#modified-mpl-20-files). Code that comes
from Seanime Tenji and is changed in a meaningful way gets an entry in
[modifications/](modifications/README.md), one file per change, listed in the index of
[MODIFICATIONS.md](MODIFICATIONS.md) (GPL-3.0 section 5a). By contributing you agree that your
contribution is licensed under the GPL-3.0 (MPL-2.0 for those modules), like the rest of the
project.

Please don't report Garceslab Anime issues to Seanime or Seanime Tenji.
