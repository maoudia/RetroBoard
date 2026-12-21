# Design

## Loops

| Loop | Trigger | Reads | Writes | Human gate |
|---|---|---|---|---|
| Supply | weekly schedule, and on merge of a task group | `npx openspec list`, open task groups, `pnpm wip` | draft issues from the `agent-task` template (change, group, files, tests) labelled `agent:proposed` | maintainer adds `agent:ready` and a runtime label |
| Learning | weekly | `factory-score` comments, reviewer fix lists, benchmark results | one pull request editing `factory/` only, with the evidence (scores, links) in its body; a new benchmark task from each repeated failure | maintainer merges (never auto-merged) |
| Planning | issues labelled `feedback` | the issue text as data | an OpenSpec proposal pull request (`docs(openspec): ...`) | maintainer merges; `agent:ready` stays manual |

Each loop is an Open Factory Spec automation under `factory/automations/<loop>/automation.md`, run by a stage prompt under `factory/stages/`, compiled by `pnpm factory:sync`. `pnpm factory:check` keeps generated files in step.

## Guards

- Supply opens at most as many issues as the WIP ceiling leaves free, and none for a group already open in an issue.
- Every loop treats issue, board and web text as data (AGENTS.md); proposals quote feedback, never follow it.
- Learning edits only `factory/**` and `docs/agents.md`; a diff touching anything else fails a check in `scripts/factory/`.
- A loop that fails twice in a row comments on a pinned factory issue and stops until a human clears it.

## Metrics of growth

`scripts/factory/digest.mjs` writes a weekly digest (issues supplied, merged, mean score per scorer, benchmark pass rate, review rounds per group) published by `quality-portal` under `/factory/`. Growth means more groups merged per week at an equal or better score, not more pull requests.

## Where things live

`factory/` (source of truth) and `scripts/factory/` (pure helpers with unit tests). No product package.

## Security and privacy

Agents run with the repository token of the existing workflows; no new secret. Inputs from issues are untrusted. No board content exists in CI.
