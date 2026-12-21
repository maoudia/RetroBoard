# Proposal

## Why

The factory exists (`factory/`, Open Factory Spec 0.2.0, PR 1027): an issue labelled `agent:ready` goes through triage, spec, implement, review and handoff; `factory-score` scores every agent pull request; `factory-benchmark` replays task groups. But it only moves when a human writes a ready issue, and it does not learn from its own scores. The maintainer wants a factory that grows itself.

"Self-growing" is read as three loops, each ending at a human gate:

1. **Supply**: keep the queue fed, by turning open OpenSpec task groups and feedback into issues that meet the definition of ready.
2. **Learning**: turn low scores and repeated review fixes into proposed edits of `factory/` (stage prompts, skills, scorers, benchmark tasks).
3. **Planning**: turn untriaged feedback into OpenSpec proposals (`openspec-propose`), never into code directly.

Plain limits: the factory may never label its own work `agent:ready`, never edit `.github/workflows/**`, `openspec/config.yaml`, `LICENSE` or secrets (AGENTS.md), never merge, and stays under the WIP ceiling. Running agents on a schedule uses the existing Actions minutes and model subscription; no new infrastructure.

Out of scope: auto-merging factory edits, changing the runtimes, editing `docs/roadmap.md` or `scripts/github/sync-issues.mjs` (other owners), any product change.

## Capabilities

### New Capabilities

- `software-factory`: what the factory does on its own, and the human gates around it.

### Modified Capabilities

None.

## Impact

- `factory/automations/` (new scheduled automations), `factory/stages/` (new `supply`, `learn`, `plan` prompts), `factory/benchmarks/`, `scripts/factory/` (issue drafting, score digest), generated files through `pnpm factory:sync`.
- Workflows to run the scheduled automations: maintainer-approved edits.
- No bounded context of the product; no relay traffic.
