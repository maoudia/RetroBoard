# Proposal

## Why

Diagnosis of 2026-11-04: apps/web is outside coverage, hundreds of lines exceed 200 characters, `transport/encrypted.ts`, `board.vue` and the i18n files are huge. Humans cannot review the diffs and parallel agents collide.

## What Changes

- Prettier (printWidth 120) on the whole repo in one commit listed in `.git-blame-ignore-revs`; ESLint budgets (max-lines 300, max-lines-per-function 60, complexity 12) as warnings.
- Split the large files with no behaviour change.
- i18n dictionaries split per bounded context, with fr/en parity test and an unused-key check.
- Unit coverage for apps/web with a ratchet; relay threshold raised.
- AGENTS.md as the single entry point; agent-task issue template and the `agent:ready` rule.

Bounded contexts: none changes behaviour. No relay traffic change.

## Capabilities

### New Capabilities

- `code-health`

### Modified Capabilities

None.

## Impact

- Whole repo (formatting), eslint config, vitest configs, i18n locales, transport, board page, AGENTS.md, issue template.
