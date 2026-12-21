# RetroBoard software factory - design (draft for approval)

Spec: Open Factory Spec **v0.2.0** (the brief said v0.1; v0.1 is a pinned historical snapshot and the current spec requires `schemaVersion: "0.2.0"`. My call: use 0.2.0).
Status: APPROVED and built: `factory/`, `scripts/factory/sync.mjs` and the three `factory-*` workflows. The last section (review status) overrides earlier sections where they differ.

## Intent

Make how agents build RetroBoard one reviewed, versioned, measurable definition (`factory/`) instead of prose scattered over `AGENTS.md`, `.claude/skills`, `.opencode/skills` and seven agent workflows, so a change to a prompt, skill or model can be scored and compared before it is kept.

## Pain (captain's answer)

Scattered and unmeasured: two runtimes (Claude, OpenCode), several hand-maintained agent files, no scoring of agent PRs, no way to tell whether a change helped.

## Goals

1. One source of truth `factory/` in OFS v0.2.0 format, valid against the OFS JSON schemas.
2. `scripts/factory-sync` compiles it into the files both runtimes read; a CI job fails on drift.
3. Every agent PR gets a score from the scorer rubrics (one comment).
4. A manual benchmark replays 3-5 past merged OpenSpec task groups on both runtimes and compares them.
5. Intake stays what it is: an OpenSpec task group, taken as an `agent:ready` issue (definition of ready in `AGENTS.md`).

## Non-goals

- No new runtime, model provider or hosting (no Warp, no Copilot).
- No rewrite of the existing CI gates (`checks`, `quality`, `e2e`, spec gate): the factory reuses them.
- No change to product code, OpenSpec content, ADRs or release flow (release-please stays).
- No auto-deploy. Deploy and release remain the existing workflows.

## Anti-goals

- Do not make `AGENTS.md` fully generated: it is rich, hand-written and read by humans. Only a marked block is generated.
- Do not let agents edit `.github/workflows/**` or `openspec/config.yaml` (existing rule, kept).
- Do not duplicate the spec gate (`scripts/ci/spec-gate.mjs`) or invent a label gate.
- No secrets in `factory/` (names only).

## Constraints (from the repo)

- Conventional Commits, one author `Claude <noreply@anthropic.com>`, no co-author trailer (hook and CI refuse it). Rebase merge only: squash adds a co-author trailer and blocks the release gate.
- `.github/` is CODEOWNERS-protected (maintainer). Workflow changes need the maintainer's sign-off.
- Zero infrastructure cost, E2E encryption, domain purity, i18n fr/en, strict CSP stay non-negotiable and live in skills.
- Toolchain: mise, pnpm 10 workspace, Node from `.node-version`. `pnpm verify` is the local gate; prettier 120 columns.
- CI actions are SHA-pinned and linted by actionlint and zizmor; new workflows must pass both.

## What exists today (facts)

- `claude.yml` (CLAUDE_CODE_OAUTH_TOKEN), `opencode.yml` (ANTHROPIC_API_KEY plus variable `OPENCODE_MODEL`), `agent-triage.yml` (nightly summary), `agent-review.yml`, `agent-review-gate.yml`, `agent-docs.yml`, `agent-automerge.yml`.
- `agent-automerge.yml` enables auto-merge (rebase) for PRs whose commits are all Claude's. It currently fails at startup (open captain item) and must be fixed first.
- `OPENCODE_MODEL` is not set on the repo, so the OpenCode workflow is currently inert.
- Skills: OpenSpec skills in `.agents/skills`, linked into `.claude/skills` and `.opencode/skills`; `retroboard-stack` exists once per runtime.

## Decision on merging (captain: "full auto")

The captain chose "nothing - full auto" for human gates. The factory therefore codifies the existing behaviour: agents open PRs and the existing automerge enables rebase auto-merge once the required checks pass; the existing spec gate still applies. This differs from the first brief ("a human always merges"); **flagged for explicit confirmation in the approval below.** If the captain wants a human merge, the only change is to disable `agent-automerge.yml`.

## Approaches

**A. Thin overlay (recommended).** `factory/` is the source; `factory-sync` generates only agent, skill and foreman-block files; existing runtime workflows stay hand-written. Adds three workflows (sync check, score, benchmark). Smallest blast radius, fixes the pain, one maintainer sign-off for three new workflow files.

**B. Full replacement.** Also generate every `claude.yml`/`opencode.yml`/`agent-*.yml` from `factory/automations`. One truth for everything, but rewrites maintainer-protected workflows and risks the working review and release gates. Larger and riskier.

**C. Docs-only `factory/`.** Write the OFS tree, no compiler. Cheapest, but drifts from the runtime files within weeks, which is the current pain.

## Design (approach A)

```
factory/
  factory.yaml                 schemaVersion 0.2.0, repo maoudia/RetroBoard, workerDefaults (claude), blueprint
  workers/{foreman,triage,spec,implementer,reviewer}/worker.md
  stages/{triage,spec,implement,review,handoff}.md
  skills/<name>/SKILL.md       retroboard-stack (split), openspec-flow, i18n-and-csp, commit-conventions,
                               module-map, verify-and-prepush, e2e-and-docs-guides, adr-rules
  runners/ubuntu.yaml          Linux sandbox; OFS requires platform.linux.dockerImage (use ubuntu-24.04 image tag), setup: mise install, pnpm install, playwright deps
  automations/openspec-task/automation.md   trigger: issue labelled agent:claude or agent:opencode (the label picks the runtime; the issue must meet the definition of ready, agent:ready), runs the foreman
  scorers/{code-quality,test-coverage,scope-discipline,spec-fidelity}/scorer.md
  benchmarks/openspec-task-groups/{suite.yaml,tasks/*.yaml}   configurations: claude, opencode
scripts/factory-sync           compile + `--check`
```

Blueprint: `triage -> spec (only when the OpenSpec change lacks a spec for the task group) -> implement -> review -> handoff`. Spec stage has no human gate (full auto); the existing spec gate remains a CI check on the PR.

Generated by `factory-sync` (header "generated from factory/, do not edit"):
- `.claude/agents/<worker>.md` and `.opencode/agents/<worker>.md` (specialists, picked by label or mention).
- `.claude/skills/<name>/SKILL.md` and `.opencode/skills/<name>/SKILL.md` for factory skills. OpenSpec skills stay as they are (symlinks into `.agents/skills`, owned by the openspec tool); the two real `retroboard-stack` folders are replaced by generated copies.
- The foreman, blueprint and stage text inside `AGENTS.md` between `<!-- factory:begin -->` and `<!-- factory:end -->`; `CLAUDE.md` keeps pointing at `AGENTS.md`.

New workflows (maintainer sign-off):
- `factory-sync-check.yml`: runs `factory-sync --check`, fails on drift. Also validates `factory/` against the OFS schemas.
- `factory-score.yml`: on agent PRs (Claude-authored commits), scores with the scorer rubrics through the existing Claude token and posts one comment. Never blocks the merge.
- `factory-benchmark.yml` (manual dispatch): for each task, check out the pinned SHA, create the issue with `agent:ready`, run each configuration (claude, opencode), score, and post a comparison table. Uses an app token because events created by `GITHUB_TOKEN` do not trigger other workflows.

Handoff: the agent comments on the PR with summary, test evidence (`pnpm verify`, `pnpm prepush` result) and open questions, per the existing definition of done.

## My calls (minor points settled; shout if you disagree)

1. OFS v0.2.0, not v0.1.
2. `AGENTS.md` keeps its hand-written text; only a marked block is generated.
3. The scorer uses the existing Claude token, not GitHub Models (no Copilot).
4. Benchmark tasks are three to five merged OpenSpec task-group PRs; candidates: #997, #1010, #1013, #966, #977 (pin each to the pre-merge base SHA at build time).
5. Skills are one folder per area, compiled once into both runtimes (removing today's duplicated `retroboard-stack`).
6. The `retro-automerge-workflow` fix is a prerequisite, handled separately by the captain's go-ahead.

## Prerequisites (captain/admin tasks)

1. Fix the `agent-automerge.yml` startup failure (held item, needs maintainer sign-off).
2. Set the repo variable `OPENCODE_MODEL` and the matching provider secret so OpenCode runs; confirm `CLAUDE_CODE_OAUTH_TOKEN` is current.
3. A GitHub App (or fine-grained token) allowed to create issues and labels, stored as a secret, for the benchmark.
4. Maintainer review of three new workflow files (CODEOWNERS covers `.github/`).
5. Branch protection keeps required checks; add `factory-sync-check` as required.
6. Runner network access for the toolchain download hosts and the npm registry (GitHub-hosted runners already allow this).

## Open questions for the captain

1. Confirm "full auto": agents' green PRs merge themselves (existing automerge), overriding the first brief's "a human always merges".
2. Approve the doc so a worker can add `factory/`, `scripts/factory-sync` and the three workflows (one PR, nothing committed before your word).

## OFS rules the build must respect (checked against SPEC.md v0.2.0)

- Exactly one worker with `workerRole: foreman`; `spawnableBy` must not be set because a blueprint is defined.
- Stage names are unique and not `start`, `end` or `foreman`; `end` must be reachable from `start`.
- Scorers: each targets exactly one of `workers`, `stages`, `scopeMode: task`; at least two labels, one at or above and one below `passingScore`; `name` unique.
- Benchmark suite targets exactly one of `worker`, `stage`, `scopeMode: task`; every task file is listed once; `startingRepoRefs` use full 40-character SHAs.
- `model` and `harness` are mutually exclusive in a worker; secrets are listed by name only.

## Review status and changes after the independent builder review

An independent scout read this doc, the repo and the OFS spec (report kept outside the repository). The doc's OFS rules were confirmed correct. It found these, which change the design:

Corrections (my calls, applied):
1. Runner image: `platform.linux.dockerImage` is a real docker image, `node:22-bookworm` with the version from `.node-version`; setup `corepack enable && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium`. (The earlier "ubuntu-24.04 tag" was invalid.)
2. Nothing executes an OFS blueprint or automation in claude-code-action or the OpenCode action. Approach A is therefore **generate-and-document**: blueprint, stages and automation become the foreman text in the AGENTS.md block and the agent files. The existing `claude.yml` and `opencode.yml` keep their own inline prompts, which are stale (`/opsx:apply`, `/opsx-apply`; the real skill is `openspec-apply-change`) and never check `agent:ready`. Fixing them is a workflow edit needing maintainer sign-off.
3. The `handoff` stage is staffed by `implementer`, inline; `triage`, `spec`, `handoff` run inline in the foreman; `implement` and `review` are child runs. `spec` is a conditional edge from `triage`.
4. Scorers: four, labels pass 1.0 / partial 0.5 / fail 0.0, `passingScore` 0.8; three target `workers: [implementer]`, `spec-fidelity` targets `scopeMode: task`. Judge model: the existing Claude token. `factory-score` triggers on same-repo PRs whose commits are all Claude's.
5. `factory-sync`: idempotent and sorted, `--check` regenerates to a temp dir and diffs, schemas vendored and validated with ajv-cli; maps worker fields to the different Claude and OpenCode agent frontmatter; must not delete `.opencode/plugins/` (firstmate tooling). The OpenSpec table in AGENTS.md goes inside the generated markers to avoid two sources. `factory-sync-check` runs on every PR (adding it as a required check is an admin step on the ruleset).
6. `.opencode/skills` has no OpenSpec skills today; sync will link or copy them there too.
7. Benchmark candidates: only #966 is a feature PR. #997, #1013, #1010 and #977 are archive or test PRs and are replaced by real `feat`/`fix` task-group PRs chosen at build time. RetroBoard merges by rebase, so the base SHA is the parent of the PR's first commit.

## Decisions only the captain can make

1. **Merge rule.** Full auto exists for Claude only: `agent-automerge.yml` merges PRs whose commits are all `noreply@anthropic.com`, so OpenCode PRs would need a human merge. Options: (a) Claude auto-merges, OpenCode PRs wait for a human (my recommendation, no workflow change); (b) force the Claude identity on OpenCode commits so both auto-merge; (c) a human merges everything (original brief). Also confirm that Claude full auto itself is wanted.
2. **Benchmark target.** A scratch repo or fork (recommended) versus the real repo. In the real repo, replays create real issues and PRs that would hit auto-merge.
3. **Approach A scope.** Accept generate-and-document (recommended), or fund a small runner script that executes the blueprint.
4. **Benchmark tasks.** Confirm replacing the archive and test PRs with real feat/fix task-group PRs.
5. **Cost.** Scoring every agent PR and two-runtime benchmarks use the Claude quota. Set a sampling rate and monthly cap (suggestion: score 100% of agent PRs, benchmark manual only).
6. **Workflow edits.** Approve fixing the stale `/opsx` prompts and enforcing `agent:ready` in the existing workflows (maintainer sign-off), or leave them as they are.

Prerequisites also confirmed: `OPENCODE_MODEL` is unset; `agent-automerge.yml` has failed at startup 10 times in a row.

## Build notes

- The compiler is `scripts/factory/sync.mjs` (`pnpm factory:sync`, `pnpm factory:check`, part of `pnpm verify`), so it sits with the other `scripts/<area>/` tools and their tests.
- The runner image is `node:26-bookworm`: `.node-version` says 26, which overrides the `node:22` example.
- `retroboard-stack` moved to `factory/skills/` as one skill and is compiled into both runtimes; splitting it into the eight skills listed above is left for a later pull request.
- Benchmark tasks: #983, #988, #990 (board-estimation-phase groups 1 to 3) and #966 (poker-deck-studio groups 5 and 6), each pinned to the parent of its first commit.
- OFS schemas are vendored in `factory/schemas/` from the spec commit `131a6e04ef01c287967a0470a55a9cf48b05b907` and validated with ajv (already a dependency of the workspace).
