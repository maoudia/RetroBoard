# Proposal

## Why

Three things a first-time participant or a moderator importing a backlog meets, measured on 2026-12-24 (`report.md`):

1. **A bad paste is answered with silence or with a wrong yes.** In the Jira import sheet a CSV with an unterminated quote is accepted ("To add: 1") with a mangled row; a binary paste and an HTML table pasted as text show no counts, no error and a disabled button, and no sentence says why (F11b). The `jira-import` spec asks for row errors in words; these inputs have none.
2. **The room speaks of a board.** The join toast and the activity feed say "joined the board" in a poker room, and the "Keep your boards on all your devices" nudge appears over a table in the middle of a round.
3. **Joining toasts cover the table on a phone.** With 20 people joining, one toast lists 21 names and sits over the seats for the length of its timer; on a desktop table of 22 seats the moderator's own seat sits under the dock.

None blocks a session, all are the difference between "works" and "feels finished" for a team that is not the author's.

## What Changes

- The import sheet answers every input: unreadable (not text), no recognisable column, malformed CSV row (the row is listed as an error, not repaired), over a limit; each in words in French and English, in the existing error list.
- Room vocabulary: poker rooms use "room" in presence toasts and activity lines (separate keys, the board's wording unchanged).
- Presence toasts group to one line "N people joined" above 3 names and never stay over the table longer than 4 seconds on a phone; the sync nudge is held back while a round is open.
- The table keeps the moderator's seat above the dock at 22 seats on a short desktop viewport and the French round title is not cut ("3 sur 3 on..." on a 412 px phone).

## Capabilities

### Modified Capabilities

- `scrum-poker`: import answers, room vocabulary, calm presence.
- `jira-import`: every rejected input has a sentence.

## Impact

- `apps/web/app/poker/import.ts`, `apps/web/app/components/poker/{PokerImport,PokerTable,PokerBar}.vue`, shared presence toast (`packages/i18n/src/{fr,en}/facilitation.ts` keys `presence.toast.*`, `chat.ts` `activity.participant.joined`: add poker variants, do not edit the board's), `packages/exporters` Jira parsers (reporting only, no new formats).
- Tests: unit on the parsers for the five bad inputs; e2e `poker-clarity.spec.ts` on phone, tablet and desktop with 20 joins; pseudo-locale overflow.
- `jira-bookmarklet-import` shares the same error list: its payload errors reuse these sentences (see that change, task 2.2).
