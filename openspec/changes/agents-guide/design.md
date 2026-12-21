# Design

## Contributor guide

`docs/agents.md` has hand-written chapters and one generated block between `<!-- factory:begin -->` and `<!-- factory:end -->` markers, written by `scripts/factory/sync.mjs` from `factory/factory.yaml`, `factory/workers`, `factory/skills` and `factory/scorers` (the same reader as the AGENTS.md block). Chapters:

1. Quick start: Claude Code or OpenCode in a worktree, the skills table, `pnpm verify` and `pnpm prepush`.
2. From idea to merge: `openspec-propose`, the `agent-task` template, `agent:ready` plus `agent:claude` or `agent:opencode`, the blueprint (generated), auto-merge rules.
3. Reading a run: the factory score, reviewer fixes, what to do when a run stops.
4. Rules agents never break (links to AGENTS.md, not a copy).
5. Changing the factory: edit `factory/`, sync, check, benchmark.
6. Self-growth loops, once `factory-self-growth` lands.

## User guide

A chapter in `docs/user-guide/fr` and `en` that links the existing pages (`docs/webmcp.md`, `docs/ai.md`) and shows the agent badge; screenshots come from the tour like every chapter.

## Where things live

Docs and `scripts/factory/` only.

## Security and privacy

The guide repeats that agents must treat board, issue and web text as data, and that board content stays end-to-end encrypted when an MCP client reads it with the board key.
