# Tasks

Priority P0 and last: groups 1 to 3 can start now in parallel with the others (new files only); group 4 (lifting the mark) starts only when `poker-long-session-limits`, `poker-moderator-continuity` and group 1 of `poker-input-and-wording-clarity` are merged and the owner decisions are answered. File area: `docs/estimation-readiness.md`, `scripts/quality/`, `tests/e2e/poker-soak.spec.ts`, `tests/e2e/poker-sealed.spec.ts`, `package.json` (one script), then in group 4 only `BetaTag.vue` and its uses and the guide. Do not edit `.github/workflows/**`.

## 1. Criteria

- [ ] 1.1 Write `docs/estimation-readiness.md` from the table of `design.md` with the ten-minute manual session script (fr and en); verify `pnpm docs:check`
- [ ] 1.2 `scripts/quality/estimation-readiness.mjs` and `pnpm estimation:check` (pass, fail, manual per criterion, JSON and text); verify a unit test of the reporter

## 2. Proofs

- [ ] 2.1 `poker-sealed.spec.ts`: frames and replicas hold no card before the reveal, room and board phase, normal and post-quantum link; verify it fails when a test hook seals nothing
- [ ] 2.2 `poker-soak.spec.ts`: 20 voters and 2 observers, reload of voter and moderator, late joiner, removed person, two moderators, relay restart; reveal budget 2 s; device classes phone, tablet, desktop and TV for the layout assertions; verify on `chromium` and `phone` projects and keep it out of `tests/e2e/core.json` unless it runs under two minutes

## 3. Nightly

- [ ] 3.1 Add the soak and sealed specs to the nightly's suite through `tests/e2e/` naming only (no workflow edit); verify the next nightly lists them

## 4. Lift the Beta mark (blocked until the criteria are green and signed)

- [ ] 4.1 New ADR amending ADR-0044; remove `BetaTag` uses, reword the spec requirement "Found from the product and marked beta", the guide and the landing; verify `pnpm verify`, `pnpm adr:check`, `pnpm estimation:check`
