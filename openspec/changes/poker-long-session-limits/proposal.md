# Proposal

## Why

A real planning session has 60 to 120 stories and a few re-votes. The room's ledger is bounded at 200 stories and 200 rounds in total (`MAX_STORIES`, `MAX_ROUNDS` of `packages/domain/src/estimation/poker.ts`), re-votes included. Measured on 2026-12-24 (readiness run, `report.md`): a paste of 250 lines keeps the first 200 without a word about the missing 50 beyond a full notice in the list, and the 201st round is refused by the fold with nothing on screen, so "Vote again" and "Next story" look broken in the middle of a session. A team that depends on the room weekly meets this exactly once, in front of its colleagues. Nothing else in the session is silent like this.

## What Changes

- **Say it before and when it happens.** At 90 % of the round budget the status line says how many rounds remain; at the limit the dock buttons that would open a round are disabled and the panel says why in words, in French and in English, with the two ways out below.
- **A way out that needs no new feature.** "Continue in a new room" creates a room seeded with the stories without an estimate (the existing `PokerFromRetro` seeding path and `new-room.ts`), and the full session is exported through the export doors as today. The moderator confirms before anything is created.
- **Paste and import tell what was cut.** A paste or import that goes over the story limit says how many lines were kept and how many were left out, before it is added (the preview already counts; the paste field does not).
- No change to the 20 voter cap, to the wire format or to the budgets of the relay.

## Capabilities

### Modified Capabilities

- `scrum-poker`: visible limits and a continuation path.

## Impact

- `apps/web/app/components/poker/PokerStories.vue`, `PokerDock.vue`, `PokerBar.vue` (status line), `apps/web/app/poker/new-room.ts`; i18n `poker` keys in `packages/i18n/src/{fr,en}/`; no change to `packages/domain`.
- Board estimation phase: the same limits apply to its queue and rounds (it folds the poker reducer); its panel gets the same sentence (`apps/web/app/components/estimation/`).
- Tests: unit for the limit helper, e2e `tests/e2e/poker-limits.spec.ts` with a ledger seeded near the cap; device classes phone and desktop.
- Docs: `docs/user-guide/{fr,en}/poker.md` (limits and the new-room path), manifest `tests/docs/manifest.ts`.
