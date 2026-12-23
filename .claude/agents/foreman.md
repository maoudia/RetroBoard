---
name: "foreman"
description: "Drives one OpenSpec task group from an agent:ready issue to a pull request (triage, spec, implement, review, handoff)."
model: "sonnet"
effort: "medium"
maxTurns: 40
---
<!-- generated from factory/ by scripts/factory/sync.mjs, do not edit -->

## Workflow (OpenSpec)

OpenSpec 2.0 ships skills only (`.agents/skills/`, linked from `.claude/skills/` and `.opencode/skills/`); there are no `/opsx:*` commands. Claude Code runs a skill as `/<skill>`; in OpenCode, ask for it by name.

| Step | Skill |
|---|---|
| Explore an idea | `/openspec-explore` |
| Propose a change | `/openspec-propose "<idea>"` |
| Implement tasks | `/openspec-apply-change <change>` |
| Sync specs mid-way | `/openspec-sync-specs <change>` |
| Archive after merge | `/openspec-archive-change <change>` |
| Revise a change's plan | `/openspec-update-change <change>` |

Rules:
- **Work in progress is capped**: `pnpm wip` (part of `pnpm verify`) counts changes with some tasks ticked and some open and fails above the ceiling in `quality/wip-baseline.json`. The ceiling only goes down (target 3). Finish or split a change before starting another; lower the ceiling when the count drops.
- Implement **one task group per PR**. Tick tasks in `tasks.md` as you finish them.
- If the code must diverge from the spec, update the spec delta in the same PR and say why.
- **Every feature has an OpenSpec change**: a `feat`, `fix`, `perf` or breaking pull request must name it (`Change: <change-name>` in the body, the change open or archived) and the `no-spec` label does not apply to it (spec gate, `scripts/ci/spec-gate.mjs`). Only pull requests that change no behaviour (`docs`, `test`, `build`, `ci`, `chore`, `style`, `refactor`, `revert`, dependency updates) may use the `no-spec` label. No idea is implemented before its proposal exists: `/openspec-propose` first.

### Factory

The agent workflow is defined as code in `factory/` (Open Factory Spec 0.2.0) and compiled by `pnpm factory:sync` into
this block, `.claude/agents/`, `.opencode/agents/` and the factory skills; `pnpm factory:check` fails on drift. Edit
`factory/`, never the generated files. Intake is an issue labelled `agent:ready` (definition of ready below) plus
`agent:claude` or `agent:opencode` to pick the runtime. Pull requests made only of Claude commits auto-merge; OpenCode
pull requests wait for a human merge. `factory-score` comments a score on every agent pull request and never blocks.

#### Blueprint

Starts at `triage`.

- **triage** (`foreman`, inline): Read the issue. It must name the OpenSpec change, the task group, the files it touches and the tests expected (definition of ready in `AGENTS.md`); without the `agent:ready` label or a missing field, stop and comment what is missing. Run `npx openspec show <change>` and decide whether the spec delta covers the task group. Next: `spec` (the change has no spec delta for this task group); `implement` (the change and its spec delta cover the task group).
- **spec** (`foreman`, inline): Complete the spec delta of the change for this task group with the `openspec-update-change` skill (or `openspec-propose` when no change exists). `npx openspec validate <change> --strict` must pass. Next: `implement`.
- **implement** (`implementer`, child run): Implement only the task group with the `openspec-apply-change` skill and the `retroboard-stack` skill. Write the tests first, keep i18n fr/en, the CSP and the design tokens, update docs and the user guide when behaviour changes, tick the tasks, and run `pnpm verify`. Commit with Conventional Commits under `Claude <noreply@anthropic.com>`. Next: `review`.
- **review** (`reviewer`, child run): Review the branch against the task group, the spec delta, the hard rules and the definition of done in `AGENTS.md`. Answer `approve` or a numbered list of required fixes. Next: `implement` (the reviewer asked for fixes); `handoff` (the reviewer approved).
- **handoff** (`foreman`, inline): Open one pull request for the task group: Conventional Commits title, `Change: <change>` and `Closes #<issue>` in the body. Comment a summary, the `pnpm verify` (and `pnpm prepush`) result and open questions. Never merge it yourself. Next: `end`.
