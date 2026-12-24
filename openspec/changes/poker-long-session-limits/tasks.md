# Tasks

Priority P0 (blocks removing the beta mark). File area: `apps/web/app/components/poker/{PokerStories,PokerDock}.vue`, `apps/web/app/poker/new-room.ts`, `apps/web/app/components/estimation/`, i18n `poker`/`estimation` keys. Does not touch `packages/domain`.

## 1. Budget and notices

- [ ] 1.1 Add the pure `roundBudget` helper and unit tests (0, 179, 180, 199, 200 rounds); verify `pnpm test`
- [ ] 1.2 Status-line notice at 90 % and at the limit, dock actions disabled with the reason, in fr and en, announced politely; verify an e2e spec with a ledger seeded near the cap on phone and desktop

## 2. Ways out

- [ ] 2.1 "Continue in a new room" with confirmation, reusing the stories-to-room seeding; verify an e2e spec: the new room holds only the undecided stories and the old one still exports
- [ ] 2.2 The paste field and the import preview say kept and left out for lines over the story limit; verify e2e with a 250-line paste
- [ ] 2.3 The same sentences in the estimation phase panel of a board; verify an e2e spec on a board seeded near the cap

## 3. Docs

- [ ] 3.1 Limits and the new-room path in the user guide (fr, en) and the manifest; `pnpm docs:tour && pnpm docs:guide`; verify `pnpm verify`
