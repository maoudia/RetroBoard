# Tasks

## 1. Contributor guide

- [ ] 1.1 Write `docs/agents.md` chapters 1 to 5 and link it from AGENTS.md "Read first" and `docs/PLAN.md`; verify links with `pnpm verify`
- [ ] 1.2 Generate the factory block of `docs/agents.md` from `scripts/factory/sync.mjs` and add it to `factory:check`, with a unit test; verify a renamed stage makes the check fail

## 2. User guide

- [ ] 2.1 Add the agents chapter to `docs/user-guide/fr` and `en` and to `tests/docs/manifest.ts`, regenerate with `pnpm docs:tour && pnpm docs:guide`; verify the guide check passes
