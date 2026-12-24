# Tasks

Priority P1 (quality of a first session; does not block removing the beta mark by itself except group 1, which the gate lists). File area: `apps/web/app/poker/import.ts`, `apps/web/app/components/poker/{PokerImport,PokerTable}.vue`, parsers in `packages/exporters`, presence strings (new `room` variants only), i18n. Does not touch `PokerStories.vue`, `new-room.ts` (limits change) or the continuity files.

## 1. Answers to bad input

- [ ] 1.1 Reason codes on rejected input in the Jira paste and CSV parsers, with unit tests for: unterminated quote, binary, HTML as text, one huge cell, semicolon CSV (still accepted); verify `pnpm test`
- [ ] 1.2 Sentences in fr and en in the import sheets of a room and a board, the disabled button says why; verify an e2e spec on phone and desktop and the pseudo-locale overflow check

## 2. Room vocabulary and calm joins

- [ ] 2.1 Room variants of the presence and activity strings, nudge held while a round is open; verify an e2e spec that no "board" word appears in a room's toasts, fr and en
- [ ] 2.2 Group and cap presence toasts in rooms (3 names, count, 4 s on phone); verify an e2e spec with 20 joins

## 3. Table

- [ ] 3.1 Keep the viewer's seat above the dock at 22 seats; fit the French round title; verify geometry assertions on a phone, a tablet, a laptop and the TV class (no pixel-width assertions)

## 4. Docs

- [ ] 4.1 Import answers in the user guide and `docs/integrations.md`; manifest; `pnpm docs:tour && pnpm docs:guide`; verify `pnpm verify`
