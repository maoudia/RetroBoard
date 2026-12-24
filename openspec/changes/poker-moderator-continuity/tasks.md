# Tasks

Priority P0 (a stuck room in front of the team blocks production use). File area: `apps/web/app/components/poker/{PokerBar,PokerSeat,PokerRoles,PokerDock}.vue`, `apps/web/app/poker/people.ts`, `apps/web/app/components/estimation/`, persistence status wiring, i18n. Do not touch `packages/domain` or `poker-long-session-limits` files (`PokerStories.vue`, `new-room.ts`).

## 1. Away

- [ ] 1.1 Pure `openerAway(presence, round, now)` with the 30 s rule and unit tests (away, back, no round, opener is the viewer); verify `pnpm test`
- [ ] 1.2 Hint sentences and the co-moderator's "Start a new round" in a room, fr and en; verify an e2e spec: opener tab closed, voters read the hint, a promoted co-moderator starts a round (phone and desktop)
- [ ] 1.3 The same in the estimation phase of a board; verify an e2e spec with a lead and a co-facilitator

## 2. Before it is needed

- [ ] 2.1 One-time moderator link reminder in the share panel and at the first reveal, flag in the device vault; verify an e2e spec that the participant link never contains the secret and the reminder shows once
- [ ] 2.2 Moderator link opened on a second device takes the role back (existing behaviour) with the new sentences; verify the existing `poker-moderation` spec still passes

## 3. Storage

- [ ] 3.1 Surface a failed local write through the persistence status and the "Save file" action; verify a unit test with a throwing storage and an e2e spec that stubs the quota error

## 4. Docs

- [ ] 4.1 User guide `poker.md`, `estimate.md` (fr, en), help dialog line, manifest; `pnpm docs:tour && pnpm docs:guide`; verify `pnpm verify`
