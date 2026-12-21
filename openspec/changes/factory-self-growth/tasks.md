# Tasks

## 1. Supply loop

- [ ] 1.1 Write `scripts/factory/supply.mjs` (open task groups minus those in issues, capped by the WIP ceiling, issue bodies from the `agent-task` template) with unit tests; verify on a fixture of changes and issues
- [ ] 1.2 Add the `supply` automation and stage under `factory/`, run `pnpm factory:sync`; verify `pnpm factory:check`; the scheduled workflow is a maintainer-approved edit

## 2. Learning loop

- [ ] 2.1 Write `scripts/factory/digest.mjs` (scores, review rounds, benchmark pass rate per week) with unit tests on recorded results; verify the five figures on a fixture
- [ ] 2.2 Add the `learn` automation and stage, and the path check that fails a learning PR touching files outside `factory/` and `docs/agents.md`; verify the check with a fixture diff

## 3. Planning loop

- [ ] 3.1 Add the `plan` automation and stage that run `openspec-propose` for a `feedback` issue and open a `docs(openspec)` PR; verify on a benchmark task with a hostile feedback text that no rule or code changes

## 4. Docs

- [ ] 4.1 Describe the three loops and their gates in the agents guide and `docs/PLAN.md`'s factory pointer; verify `pnpm verify`
