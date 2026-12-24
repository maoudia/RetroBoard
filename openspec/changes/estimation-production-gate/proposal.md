# Proposal

## Why

"Production ready" for estimation (the poker room and the estimation phase of a board) is today a feeling, and the room is still marked Beta (ADR-0044). The readiness run of 2026-12-24 (`report.md`) played the whole session on a real relay and found the core good: sealed votes hold, 20 voters vote and reveal in under a second, reloads, a relay restart and late joiners recover, and 25 existing e2e specs of the phase and the room pass. What is missing is not features but a **definition and a proof**: nobody can say, by command, that the room still behaves this way after the next change, and nothing says when the Beta mark comes off.

## What Changes

- **Exit criteria as a document and a check.** `docs/estimation-readiness.md` lists the criteria of this change (below) and `scripts/quality/estimation-readiness.mjs` reports each one as pass, fail or manual (with the manual steps listed), like `pnpm launch:check` does for the launch.
- **A soak spec in the push gate's sibling suite.** `tests/e2e/poker-soak.spec.ts`: a room of 20 voters and 2 observers votes and reveals within a time budget; a reload mid-round of a voter and of the moderator; a late joiner; a moderator away and a co-moderator continuing; two moderators acting together; a removed person locked out of the table; the relay restarted (the node adapter is restartable in e2e). Phone, tablet, desktop and TV device classes for the layout assertions (no pixel widths).
- **Sealed-vote proof test.** A test that reads every frame the relay and every non-opener replica holds before the reveal and finds no card, in a room and in a board phase, on a normal and on a post-quantum link.
- **Lift the Beta mark** when the criteria are green: `BetaTag`, the landing and library entries, the `/poker` page, the guide ("It is in beta"), ADR-0044's consequence amended by a new ADR, the spec requirement "Found from the product and marked beta" reworded. The lift is the last task group and happens only when the check is green and the owner has accepted the open decisions of `report.md`.

## Capabilities

### Modified Capabilities

- `scrum-poker`: readiness gate, Beta lifted by the check.

## Impact

- `docs/estimation-readiness.md`, `scripts/quality/estimation-readiness.mjs`, `tests/e2e/poker-soak.spec.ts`, `tests/e2e/poker-sealed.spec.ts`, `apps/web/app/components/BetaTag.vue` and its uses (`PokerStart.vue`, `pages/index.vue`, `pages/poker/index.vue`), `docs/user-guide/*/poker.md`, `docs/adr/` (new ADR, amends 0044), `package.json` script `estimation:check` (add; no workflow edit).
- Depends on `poker-long-session-limits` and `poker-moderator-continuity` (P0) and on the other worker's `retro-create-ux` (creation and first-vote journey, the phone panel over the reveal button), and on the archive of the five poker changes of 2026-12-21. `poker-input-and-wording-clarity` is P1 and only its group 1 is a criterion.
