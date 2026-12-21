# Proposal

## Why

Agents appear in three places and no single guide explains how to use them: the delivery factory (`factory/`, the AGENTS.md block, `.claude/agents`, `.opencode/agents`), the local workflow (Claude Code or OpenCode with the OpenSpec and `retroboard-stack` skills), and agents inside the product (the MCP server `apps/mcp`, WebMCP for browser agents, the local AI companion, agent participants on a board). The maintainer wants a guide to how to use agents.

What already exists: AGENTS.md (rules and the generated factory block), `docs/DEVELOPMENT.md`, `docs/webmcp.md`, `docs/ai.md`, the `agent-task` issue template, the user guide chapters on agents in a board.

## What Changes

- `docs/agents.md`, one contributor guide in English: run an agent locally, write an `agent:ready` issue, pick a runtime label, follow a run through the blueprint, read the factory score, answer a reviewer, what an agent may never do, how to change the factory (edit `factory/`, `pnpm factory:sync`).
- A section generated from `factory/` (stages, workers, skills, scorers) by `pnpm factory:sync`, so the guide cannot drift; `pnpm factory:check` fails on drift as it does for the AGENTS.md block.
- A "Use agents with your boards" part of the user guide (fr and en): connect an MCP client, WebMCP in the browser, the local AI companion, how agent participants are labelled; pointing to the existing pages.

Out of scope: new agent features, changes to the factory, the runtimes or the workflows.

## Capabilities

### New Capabilities

- `agents-guide`: the guide to using agents, for contributors and for board users, kept in step with the factory.

### Modified Capabilities

None.

## Impact

- `docs/agents.md`, `scripts/factory/sync.mjs` (one more generated block), `docs/user-guide/<fr|en>/`, `tests/docs/manifest.ts`, links from AGENTS.md "Read first" and `docs/PLAN.md`.
- No product code, no relay traffic.
