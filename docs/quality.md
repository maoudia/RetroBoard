# Quality reports

Every commit on `main` runs `.github/workflows/quality.yml` (unit tests and the core e2e specs: the gate of Release and Deploy, about 6 minutes)
and then `.github/workflows/quality-reports.yml` (the slow tail: mutation, the Allure report; it does not gate a release):

| Job (workflow) | What | Kept as |
|---|---|---|
| Unit tests and coverage (quality) | Vitest with v8 coverage and the coverage ratchets | Pages `coverage/`, `unit/results.json`; artifact `quality-unit` |
| Playwright core (chromium, 4 shards; `e2e.yml`, which `quality.yml` calls on main) | The push gate: the specs of `tests/e2e/core.json` against the Node adapter (`E2E_TARGET=node`), then a short run against `wrangler dev` (the `workerd` list of `core.json`: encryption, sync, reconnection, one create-and-join) in the job "Playwright wrangler (short)". On a pull request the required checks "Playwright (chromium 1/2)" and "2/2" are gate jobs that need the four shards (`scripts/ci/scope.mjs`) and pass without them for a documentation-only change (docs/**, openspec/**, root *.md that no build or spec reads) and for a release branch that only moves the version and the changelog | The Allure report; artifact `playwright-<project>-<n>` (HTML report, JSON, traces) |
| Mutation testing (reports) | Stryker on the pure packages, one full pass per package in parallel (6 shards), merged and compared with the floors by the ratchet job | Pages `mutation/` (one report per package); artifacts `mutation-shard-<package>`, `quality-mutation` |
| Allure report (unit + every e2e shard + mutation) | `allure-vitest` and `allure-playwright` write raw results when `ALLURE_RESULTS_DIR` is set; `allure generate` aggregates them with a history file kept on Pages; `scripts/quality/mutation-allure.mjs` turns the Stryker report into results (one per package, one failed result per undetected mutant) | Pages `allure/` (report and `history.jsonl`); artifacts `allure-results-*` |
| Image scan, signature, SBOM | On release: Trivy scan before the push, cosign signature, build provenance attestation, SBOM on the GitHub Release (`release.yml`) | Code scanning; release assets |
| Scorecard | OpenSSF Scorecard on main and weekly (`scorecard.yml`; it reads check runs, hence `checks: read`) | Code scanning; the OpenSSF API |
| Review gate | The Actions bot approves a pull request when the spec gate, CodeQL, dependency review and OSV are green and the scanner has no open alert or comment (`agent-review-gate.yml`) | The review on the pull request |
| Signed static build | On release: archive of the static site, SBOM, cosign bundles and provenance attached to the GitHub Release (`release.yml`, job `assets`; verification in `docs/self-hosting.md`) | Release assets |
| Deploy | Gated production deploy with smoke test and automatic rollback, PR previews (`deploy.yml`, `preview.yml`, dormant until configured, `docs/runbooks/deploy.md`) | GitHub deployments |
| Publish (reports) | Deploys the Allure report as the GitHub Pages front page, with `coverage/` and `mutation/` beside it, even when a test job failed | https://maoudia.github.io/RetroBoard/ |

Artifacts are kept 30 days. The site keeps the last report only; the trends come from the Allure history file
(`history.jsonl`, the last 20 runs, published at the site root).

## OpenSSF Scorecard

Public score of `github.com/maoudia/RetroBoard` (https://scorecard.dev/viewer/?uri=github.com/maoudia/RetroBoard). Change `scorecard-hardening`
works on it; the checks and who moves them:

| Check | 2026-11-08 (7.3) | What moves it | Owner |
|---|---|---|---|
| Code-Review, Branch-Protection | 0, 3 | the ruleset (one approval, code owners, no bypass) and `agent-review-gate.yml`; the ruleset is applied by the maintainer (`docs/runbooks/repo-settings.md`) | maintainer |
| Pinned-Dependencies | 9 | digests in the `Dockerfile`, lockfiles in `docker/*` (`scripts/ci/test/image-pins.test.ts`) | Dependabot |
| Signed-Releases | -1 | the `assets` job of `release.yml` (from the first release after the change) | release workflow |
| SAST, CI-Tests | -1 | `checks: read` in `scorecard.yml` | scorecard workflow |
| CII-Best-Practices | 0 | the badge, blocked by the licence (`docs/security/best-practices.md`) | maintainer |
| **Maintained** | 0 | nothing to do: it turns green by itself once the repository is 90 days old and keeps getting commits | time |
| **Contributors** | 6 | nothing to do: it needs contributors from more than two organisations | community |

Do not chase the two bold rows. The checks that already scored 10 (Dangerous-Workflow, Token-Permissions, Binary-Artifacts, Vulnerabilities,
Security-Policy, Fuzzing, Packaging, License, Dependency-Update-Tool) must stay there: when one drops, the Scorecard workflow shows it in code
scanning and the maintainer owns the fix. The score after the change is read on the first run on the new head and written here by the maintainer
(`docs/owner-checks.md`); the target is 9.0 or more.

## Relay targets

The relay has two runtimes (ADR-0036): the Worker with its Durable Object (`wrangler dev`) and the Node adapter (`apps/relay/dist/node.mjs`, built by `pnpm --filter @retroboard/relay build:node`). The same checks run against either:

```bash
node scripts/smoke.mjs http://127.0.0.1:8787            # site, headers, one live frame across the relay
node scripts/relay-contract.mjs http://127.0.0.1:8787   # the frame sequences and close codes of the relay-core spec
E2E_TARGET=node pnpm e2e:core                           # the push gate against the Node adapter (E2E_TARGET=workerd, the default, is wrangler dev)
```

`E2E_TARGET` is read by `playwright.config.ts` (so `pnpm e2e` and `pnpm e2e:core` both honour it): `node` bundles the adapter, starts it on the
generated site with its per-address caps off (every test comes from 127.0.0.1) and the specs run unchanged. The contract script takes any base URL;
`apps/relay/test/node.test.ts` also runs it against an in-process adapter, and fails when the limits the script mirrors drift from `LIMITS`.

In CI (`e2e.yml` on pull requests and, called by `quality.yml`, on main; `nightly.yml`):

| Job | Runs |
|---|---|
| `Playwright (chromium 1/2)`, `(2/2)` (the required checks) | `pnpm e2e:core` with `E2E_TARGET=node` |
| `Playwright wrangler (short)` | the `workerd` list of `core.json` against `wrangler dev` (pull requests and main) |
| `Relay checks (node and workerd)` | `scripts/ci/relay-checks.sh <target>` for each target in turn: starts it on the generated site, runs the smoke test and the contract |
| Nightly `Playwright (...)` | the full suite on Chromium and the layout specs on the other engines and devices, with `E2E_TARGET=workerd` |

The gate runs in four shards of three Playwright workers (`E2E_WORKERS` in `e2e.yml`: the runners of a public repository have 4 cores) and
`fullyParallel` is on, so a long file is split over the shards. A spec whose tests share something outside the browser (the fake OneDrive
account) sets `test.describe.configure({ mode: 'default' })`. The nightly gives its Chromium shards two workers (with one, the whole suite ran into the 45-minute limit on 2 January 2027) and one to every other project. Before this (run of 1 January 2027, one
worker): shards of 879, 797, 829 and 479 s, relay checks on two runners, and the unit tests of a push to main run twice.
Measured on the pull request (2 January 2027, three workers, job time): 526, 414, 497 and 568 s, so the longest shard went from 14.7 to 9.5
minutes and the four together from 50 to 33 runner minutes; the short wrangler run stays at 280 s.

The deploy and release gates wait for the whole Quality run, so a regression on either runtime blocks them.

## Accessibility in the push gate

`a11y`, `theme-contrast` and `keyboard` are in `tests/e2e/core.json` (change `a11y-gate-and-derived-contrast`, tasks 1.1 to 1.3): a pull request
fails on an axe violation on any route or dialog, on a theme whose text falls under 4.5:1, or on a keyboard regression, on Chromium. Cost, measured on
Chromium against the Node adapter on 2026-11-14: the three specs are 60 tests and took 2.2 minutes on one worker (the worker count of CI), so about
1.1 minutes more per shard of `Playwright (chromium 1/2)` and `(2/2)`, and the same on `Playwright wrangler`. The core suite is 151 tests and took
1.8 minutes with the parallel workers of a developer machine. The nightly runs them on Chromium with the rest of the suite.

## Nightly gate

The nightly run (`nightly.yml`) is the cross-browser gate of releases R1 and R2 (definition and dates: `docs/roadmap.md`, section
Nightly gate). In short: the nightly retries a failed test twice, WebKit reports but never gates, and a spec listed in
`tests/e2e/quarantine.json` runs and is reported but does not fail its job. The list only shrinks (`pnpm quarantine`, the ceiling
in `quality/quarantine-baseline.json`, part of `pnpm verify`). `pnpm nightly:streak -- --target=14` prints how many scheduled
nights in a row were green by that definition (needs the `gh` CLI). To take a spec out of quarantine: fix it, run it
nightly, delete its entry and lower the ceiling.

The nightly run also has a `Lighthouse` job (change `a11y-gate-and-derived-contrast`, task 1.4): `pnpm lighthouse` against the Node adapter on the
generated site, mobile profile, 6 pages in light and dark, against `quality/lighthouse-budgets.json` (one budget object per form factor, `mobile` and `desktop`) (every page needs 100 for accessibility; the landing, a format page
and the What's new page need 95 for performance; every page needs an SEO score of 100 once `apps/web/site.json` switches indexing on: while the site is noindex the `is-crawlable` audit fails by design, so SEO is scored and shown but not gated), each page scored 5 times with the median kept (`LIGHTHOUSE_RUNS`: a single run on a shared runner swung /privacy from 100 to 65). The runs go in rounds after one discarded warm-up round, because a runner stays slow for minutes and consecutive runs of one page share the slowdown; the throttling settings are pinned in the script (simulated 4G, 4x CPU); and a page whose median misses its budget is scored `LIGHTHOUSE_EXTRA_RUNS` (default 10) more times, the verdict being the median of all its runs. The script takes two flags (change `public-launch`, task 3.1): `--form-factor=mobile|desktop|both` (default `mobile`; `desktop` has no throttling and a 1350x940 window; `both` doubles the duration) and `--runs=n`, which scores every page n times and keeps the median (it wins over `LIGHTHOUSE_RUNS`). Without `--runs` the landing on mobile is scored 3 times at least, the other pages once (or `LIGHTHOUSE_RUNS` times), so a local run is 12 scoring rounds of the landing and 12 of each other page per form factor (6 pages, light and dark, 3 rounds for the landing, one warm-up round); measured on 26 November 2026 it took about 19 minutes on mobile on a busy developer machine (the scoring is bound by wall time, not CPU), and `--form-factor=both` roughly doubles it; the table and a miss name the form factor. The budget is never lowered: a real regression stays under 95 at any sample size (the nightly of 14 November 2026 scored the landing 94 and /new 79 on a build whose `apps/web` was byte-identical to one that scored 99 and 96). The scores are a table in the job summary and a budget miss fails the job, so it makes the night red like any gating job.

## Release path

`release.yml` opens the release PR (version and changelog only) once Checks and Quality are green on main (Quality is the unit tests and the core e2e specs, the slow tail runs in `quality-reports.yml` and does not hold the release), then merges it
by itself. The PR is opened with the Actions token, so GitHub holds its own `pull_request` runs at `action_required` until
someone approves them; the workflow therefore dispatches the required checks on the release branch (Checks, E2E, Security,
ADR: about 6 minutes together; E2E skips its browser jobs when the branch only moves the version and the changelog, because its parent
passed them on main, `scripts/ci/scope.mjs`) and deletes the held runs. No click, no second full suite. Mutants, Spec gate and
Dependency review always run and pass with nothing to do outside a pull request: a required check that is skipped is not a
result the merge box accepts.

The check runs of a dispatched run are not counted by the pull request, however green they are: on release PR 1.52.1 all 12
required contexts had a successful check run on the head commit, `gh pr checks --required` listed only CodeQL and the merge
state stayed BLOCKED (the ruleset's required-status-checks rule; no review, approval or other rule applies). A commit status
belongs to the commit, so once the dispatched runs finish the workflow copies each required context that the pull request
does not report as a check run onto the head commit as a status of the same name. The contexts are read from the ruleset
of main, the state is the real conclusion of the dispatched check run (success only for `success`), and a required context
that no dispatched run reports fails the step by name, so no check is dropped or invented.

Measured on 2026-11-13 (GitHub API, `run_started_at` to `updated_at`):

| Step | Before (releases 1.51.0 to 1.52.0) | Target |
|---|---|---|
| Release job (open PR, wait, merge, tag) | 38 min on 1.52.0; the checks it waits for take about 5 min, the rest was the held runs and then their second full run | about 6 min |
| Quality on main (gate of the release) | 17 to 48 min, median about 25 (it included mutation, the rest of the e2e suite and the Pages report) | about 6 min once the slow tail moved to `quality-reports.yml` |
| Nightly | 27 to 36 min when it passes | see the same change |

If the release PR still does not merge, the failed step of the release job prints the merge state and every check the pull
request sees. To unstick an open release PR, run `gh workflow run release.yml`: it dispatches the checks again,
copies their results and merges. If the held runs could not be deleted or the statuses do not unblock the merge, the
fallback is a GitHub App token for release-please (a secret only the owner can add): its pull request starts its own
`pull_request` runs and none of this is needed.

### Test matrix (reduced 2027-01-01, owner decision)

One list of screens, one job per device or engine:

| Project | Screen | Runs |
|---|---|---|
| `chromium` | desktop, 1280 x 720 | every spec, 3 shards nightly; the core specs on every pull request and on main, 4 shards |
| `phone` | Pixel 7, 412 x 839 | the layout specs (`tests/e2e/layout.json`), nightly |
| `tablet` | 768 x 1024 | the layout specs, nightly |
| `tv` | 2560 x 1440 | the layout specs, nightly |
| `firefox`, `webkit` | desktop | the layout specs, nightly; WebKit reports and does not gate |

A spec that checks several sizes by itself loops over `tests/e2e/screens.ts` (phone 360 x 740, tablet 768 x 1024, laptop 1440 x 900,
TV 2560 x 1440) and stays out of `layout.json`: desktop Chromium already runs it on each of them. The nightly went from 17 Playwright jobs to
8, and the five jobs that ran the rest of the suite after every merge are gone (the nightly runs those specs). What this gives up: Firefox
and WebKit no longer run the specs outside the layout list.

### Nightly timing (measured 2026-11-12 and 2026-11-13, before the matrix was reduced)

The nightly was 29 jobs of 9 to 19 minutes each (about 400 job-minutes in total) until 2026-12-23, when the width projects became device classes: it was then 17 jobs on a plan that runs 20 jobs at a time, so
a run takes the longest of: total work divided by 20 (about 20 minutes), and the slowest job plus the wait of the jobs
that started in a second wave. Last green nightly (run 43310995127): 30.4 minutes, of which the last 9 jobs waited up to
13.5 minutes in the queue. What was tried:

| Idea | Result | Decision |
|---|---|---|
| More shards | Each extra job adds about 35 s of checkout, install and build to the same test time, and the plan has no free slot for it: the queue grows | not adopted |
| Caching | Checkout, pnpm, Node setup (with the pnpm cache), install and `pnpm generate` take 35 to 40 s of an 850 s job (under 5%, the rule is 20%): the e2e step is over 90% of every job | not adopted |
| Two Playwright workers per job (`E2E_WORKERS=2`), 20 jobs in one wave | Total work 319 job-minutes instead of 400, but the wall time was 27.3 minutes (WebKit shards of 6 ran 20 to 27 minutes), and two parallel workers load the runner and the dev server | not adopted, flakiness risk for the nightly gate |
| Longest jobs first in the matrix (WebKit, then Firefox) | A matrix starts its jobs in the order listed: slow jobs last made the second wave wait for them. Free, no loss of checks. The one run on a branch was queued behind another nightly (41 minutes, 24 minutes of it queue), so the saving is not measured; the estimate is 30 to about 22 minutes | adopted, to be measured on the first scheduled nightly |

Further gains need less total work (fewer duplicated viewports on the same specs) or more concurrent runners, both
decisions for the owner.

## CI timings by job and step (change `ci-toolchain-speed`, tasks 1.1 and 1.2)

### Durations (measured 2026-12-04)

Median and maximum job duration in minutes over the last 10 successful runs on `main` (6 for Quality reports, the only
ones since it left the release gate), from the GitHub API (`gh api repos/<repo>/actions/runs/<id>/jobs`, `started_at` to
`completed_at` of each job and step). Steps under 20 s are left out. The API does not report cache hits, so none is
listed.

| Workflow | Job | Median | Max | Longest step (median) |
|---|---|---|---|---|
| Checks | Specs, lint, types, architecture, unit | 3.6 | 4.7 | Unit tests with coverage ratchets 2.3, `pnpm typecheck` 0.6 |
| Checks | Static build, bundle budget, Worker dry run | 0.7 | 0.8 | |
| Checks | Workflow lint, Conventional Commits, Mutants of the changed files, Spec gate | 0.1 to 0.4 | 0.4 | |
| Quality | Playwright chromium 1/2 | 17.2 | 19.1 | `pnpm e2e:core` shard 16.1 |
| Quality | Playwright wrangler chromium 1/2 | 16.1 | 20.4 | `pnpm e2e:core` shard 15.0 |
| Quality | Playwright chromium 2/2 | 11.6 | 13.0 | `pnpm e2e:core` shard 10.4 |
| Quality | Playwright wrangler chromium 2/2 | 10.7 | 12.8 | `pnpm e2e:core` shard 9.5 |
| Quality | Unit tests and coverage | 3.6 | 4.4 | Unit tests with coverage 2.8 |
| Quality | Relay checks (node, workerd) | 0.7 to 0.8 | 1.1 | |
| Quality reports | Mutation testing protocol 1/1 | 28.3 | 29.2 | the shard 27.8 |
| Quality reports | Mutation testing application 2/3 | 26.1 | 28.1 | the shard 25.5 |
| Quality reports | Playwright rest of the suite chromium 1/5 to 5/5 | 5.3 to 7.9 | 8.2 | `pnpm e2e:rest` shard 4.2 to 6.8 |
| Quality reports | Mutation testing domain, application 1/3 and 3/3, crypto, exporters, sync | 1.9 to 6.5 | 7.7 | the shard |
| Quality reports | Publish reports to GitHub Pages | 0.9 | 0.9 | |

Reading: the framework build is not the long pole (the static build job is 0.7 min). The gate of a release is the two
core e2e shards of Quality (11.6 and 17.2 min, in parallel), where the shard step is over 90% of the job; the unbalanced
split (17.2 against 11.6 min) is the lever for task 2.1. After the gate, two mutation shards (protocol, application 2/3) take
26 to 28 min and set the length of Quality reports, which does not hold the release.

### Native typecheck and Oxlint spike (task 1.2)

Run on a developer machine (Apple silicon, warm disk) against this repository at commit `f0785cb7`, outside the
worktree: `typescript@7.0.2` (the npm `latest` tag, the native compiler; `npm view typescript dist-tags`) and
`oxlint@1.96.0` (MIT; `npm view oxlint version license`), installed in a scratch directory and run on the repository's
own tsconfig files with `tsc --noEmit -p tsconfig.json`.

| Check | Current | Native | Errors on the repository |
|---|---|---|---|
| `packages/*` typecheck (9 packages, `src` only) | tsc 6.0.3: 0.2 to 1.1 s each, 4.5 s in total | tsc 7.0.2: 0.06 to 0.17 s each, 0.85 s in total | 0 and 0 |
| `apps/web` typecheck | `vue-tsc --noEmit`: 5.3 s | `tsc` 7.0.2: 0.37 s | 0 and 0 |
| Lint of `packages` and `apps` | `eslint .`: 6.7 s | `oxlint packages apps` with its default rules: 0.08 s | 0 errors; warnings from rules ESLint does not run, for example `unicorn/no-useless-fallback-in-spread` |

Missed errors, on fixtures made by appending a type error to a source file and reverting it:

| Fixture | tsc 6 / vue-tsc | tsc 7 |
|---|---|---|
| Two type errors in a `packages/domain` `.ts` file (`const x: number = "x"`, a function returning its `string` argument as `number`) | 2 | 2 |
| One type error in the script block of a `.vue` file of `apps/web` | 1 | 0 (a `.vue` file is not a TypeScript file: 165 of them in `apps/web`) |

Findings:

- TypeScript 7 finds the same errors as TypeScript 6 on plain `.ts` files and is about 5 to 15 times faster, but it
  cannot replace `vue-tsc` for `apps/web`: it misses every error inside a `.vue` file. No native Vue checker is stable
  yet, so `vue-tsc` stays for the web app.
- In CI the typecheck step is 0.6 min of the 3.6 min `Specs, lint, types, architecture, unit` job (about 17%); the
  whole job is dominated by the unit tests with coverage (2.3 min). Moving the packages to tsc 7 saves at most about 0.4 min
  of that job (about 11%), below the 20% rule of the change, so it is not adopted on its own.
- Oxlint is fast but the ESLint configuration here is small (the Vue template rules `vue/html-self-closing` and
  `vue/multi-word-component-names`, and `@typescript-eslint/no-explicit-any`) and lint is not among the steps over
  20 s in CI. Oxlint cannot lint Vue templates, so ESLint stays and Oxlint would only add a second tool.

Decision for task 2.2: nothing in this spike saves 20% of a job on its own. Revisit when a native Vue checker is stable
or when the typecheck step grows; the e2e shards (task 2.1) and the mutation shards are where the minutes are.

### E2E and toolchain adoption (tasks 2.1 and 2.2, measured 2026-12-10)

Rule of the change: adopt only what removes at least 20% of a job without dropping a check. Measured on the last 10
successful Quality runs on `main` (median of the Chromium gate jobs):

| Idea | Measure | Decision |
|---|---|---|
| One build artifact for the matrix | `pnpm generate` is 13 s and `pnpm install` 13 s of a 700 to 1000 s job (about 2% each); an artifact also needs an upload and a download per job | not adopted (under 20%) |
| Chromium sharding | already in place (`1/2` and `2/2`); the shards are unbalanced (965 s against 626 s), balancing them would save about 170 s of the longest job (about 18%), and a third shard renames the required contexts `Playwright (chromium 1/2)` and `2/2`, which the ruleset of `main` pins and `release.yml` copies by name | not adopted (under 20%, and a rename would drop a required check) |
| Affected-spec selection on pull requests | the core specs are the required gate; selecting them by changed files would let a pull request skip a spec whose dependency the selection missed | not adopted (it would weaken a required check) |
| tsc 7 for the packages, Oxlint | see the spike above: at most about 11% of the Checks job | not adopted; `vue-tsc` stays (an error in a `.vue` file is missed by tsc 7) |

The error set is unchanged because no tool was replaced.

### Release path and nightly, verified 2026-12-10 (tasks 3.1 to 3.3)

- Release (3.1): the 10 latest successful `release.yml` runs have a release job of 0.1 to 0.6 min (target under 10), with
  no approval click; the dispatched checks and their copied statuses are the ones described in Release path.
- Quality on main (3.2): the gate is the unit job and the core e2e shards, 11.6 to 17.2 min (median), against a median of
  about 25 min before (17 to 48); mutation and the rest of the suite run in Quality reports after it.
- Nightly (3.3): the matrix lists WebKit first, then Firefox, as adopted on 2026-11-13. The baseline of 30.4 min is no
  longer comparable: the nightlies of 2026-12-01 to 2026-12-09 took 60 to 76 min and were all red, with jobs of 20 to 45
  min (against 9 to 19) and up to 36 min in the queue, on a plan shared with the pull request runs. The ordering is not the
  cause (the jobs themselves doubled and fail with the suite's own retries); the failing specs are a separate matter for
  the nightly streak (`pnpm nightly:streak`).

## Mutation ratchet

The floors in `quality/mutation-baseline.json` are 100 for every package (change `mutation-score-100`): a mutant that
no test notices fails the build. `scripts/quality/mutation-score.mjs` reads `reports/mutation/mutation.json` and fails
the job when a score is below its floor or lower than the previous main run (read from the published
`mutation/summary.json`). There is no tolerance. Never lower a floor to make a build pass.

### A mutant survived

Run `pnpm mutation:changed` (also part of `pnpm prepush`): it mutation-tests the lines you changed (the changed ranges of each file; a new file whole) and lists the
survivors with the line and the replacement. Then, in this order:

1. **Kill it.** Add a test that fails with the mutation: assert the exact value, the boundary (`>=` against `>`), the
   order of a sort in any input order, the exact object a command sends.
2. **Simplify the code** when the mutant shows a guard or a default nothing needs (a branch the next line already
   covers, a fallback that cannot be reached). Dead code is the most common cause of a survivor.
3. **Waive it** only when the mutant is equivalent (it cannot change any behaviour): put
   `// Stryker disable next-line <Mutator>: <reason>` above the line, with the named mutator (never `all`) and a
   reason of a few words that says why no test can tell the difference. Blocks need a matching
   `// Stryker restore <Mutator>`. `scripts/quality/stryker-disables.mjs` (unit tested, run by `pnpm verify`)
   refuses a waiver without a mutator or a reason.

CI runs a full pass (`--force`) on every main commit: a restored incremental cache kept survivors that
new tests already kill, and the floors are 100. Locally the cache (`reports/stryker-incremental.json`) makes `pnpm mutation`
faster, but delete it when a result looks stale after you changed a test.

## Run locally

```bash
pnpm test:coverage                 # coverage/index.html
pnpm generate && pnpm e2e          # playwright-report/ (CI=1 adds JSON, JUnit, videos)
pnpm mutation                      # reports/mutation/index.html
pnpm mutation:changed              # only the files you changed; fails on a survivor
node scripts/quality/mutation-score.mjs
```

## One-time setting

GitHub Pages must use **GitHub Actions** as its source: repository Settings > Pages > Build and
deployment > Source: GitHub Actions. Until then the publish job fails; the other jobs and the
artifacts are unaffected.

## Allure report

One aggregated report per main commit, the front page of https://maoudia.github.io/RetroBoard/ (`/allure/` redirects to it; change `allure-report-aggregation`, Allure 3, Apache-2.0). Coverage is at `/coverage/` and the Stryker report at `/mutation/`.
Locally: `ALLURE_RESULTS_DIR=allure-results/unit pnpm exec vitest run`, then `pnpm exec allure generate allure-results/unit --clean` and open `reports/allure/index.html`.
History is the `history.jsonl` file the previous run published next to the report; the `pages` job downloads it before generating and publishes the updated file. Nothing is stored outside GitHub Pages.

## Launch readiness

`pnpm launch:check` (change `public-launch`, `scripts/launch/readiness.mjs`, gates in `scripts/launch/gates.json`) measures the R2 gate of `docs/roadmap.md` in one run: the nightly streak (`pnpm nightly:streak`, needs `gh`), Lighthouse on the landing on mobile (median of 3 runs, performance at least 95; needs `pnpm dev:worker`, about 10 minutes), axe on the public pages (the `a11y`, `format-pages` and `whats-new` specs), the `brand-identity` and `landing-v2-and-product-video` changes archived, and the guide link on the landing. It prints one line per gate, exits non-zero when one is red and writes `docs/launch/readiness.md`. `--skip=lighthouse,axe` leaves gates out; a skipped or unmeasured gate is red, never a pass. `pnpm launch:media:check` (in `pnpm verify`) keeps the launch pictures and video current.
