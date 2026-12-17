# Design

## Context

Refactor-only change: behaviour, wire format and UI stay identical. `pnpm e2e:core` is the safety net.

## Goals / Non-Goals

**Goals:** smaller files, enforced budgets, measured coverage, a clear agent contract.

**Non-Goals:** behaviour change; editing `.github/workflows`; changing the relay protocol.

## Decisions

- One commit per task group; the formatting commit is isolated and added to `.git-blame-ignore-revs`.
- Budgets start as warnings and are raised to errors only once splits land (per-file overrides keep known offenders listed).
- i18n split keeps the merged message object identical, so call sites do not change.
- Coverage thresholds are set at the measured value, then ratcheted.

## Risks / Trade-offs

- Formatting conflicts with open pull requests: land it right after the others.
- Splits may be only partly done in one pull request; remaining offenders stay listed as warnings.
