# Proposal

## Why

The reveal key of a round is the opener's alone (`round.reveal` is accepted only from the round's opener, ADR-0042), which keeps the votes sealed and is right. The cost is that a moderator whose laptop sleeps, whose battery dies or whose network drops in the middle of a round stops the whole room. Measured 2026-12-24 (`report.md`, F2): the voters see "Waiting for Ann." and the seat says "Reconnecting..." for as long as the moderator is gone, and nothing tells them, or the moderator beforehand, what can be done: a co-moderator can start a new round (the role exists and works), but nobody is told to make one, and the moderator link that restores the role on another device is not offered before it is needed. The same holds for the facilitator of a board's estimation phase, who has co-facilitators but no hint. A weekly team meets this the first time a moderator joins from a train.

The reload and the return of the moderator work (F1, F2b), and a relay restart recovers by itself (F16); only the unattended, unannounced dead end is the gap. A second small gap in the same area: with the browser's storage unwritable the room cannot be reopened after a reload and nothing says why (F14).

## What Changes

- **Say who can continue.** After 30 seconds of the opener being away, every voter's hint says in words that the moderator is away and, if a co-moderator exists, that they can open a new round (and that the round in progress is lost, the votes being sealed to the absent device). The co-moderator's dock offers "Start a new round" with that sentence.
- **Before it is needed.** The moderator's share panel and the first reveal toast offer, once per room, "Keep your moderator link: it brings the role back on another device", with the copy action that exists today; no new secret is created.
- **A named deputy, no new role.** On creating a room with more than one voter, the participants menu proposes "Make Bob a co-moderator" as an ordinary promotion that exists today; nothing automatic.
- **Storage that cannot be written.** When the device refuses to keep the room (quota or private mode), the page says it in words and offers "Save a file" (existing action); no silent loss.
- Votes stay sealed to the opener; the relay learns nothing new; no server storage.

## Capabilities

### Modified Capabilities

- `scrum-poker`: away moderator, moderator link reminder, storage failure notice.
- `board-estimation`: the same away notice for the facilitator of a phase.

## Impact

- `apps/web/app/components/poker/{PokerBar,PokerSeat,PokerRoles,PokerDock}.vue`, `apps/web/app/poker/people.ts`, `apps/web/app/components/estimation/`, persistence notice in the shared layout (check `local-data-durability` first and reuse its status component rather than adding a second one); i18n fr and en.
- Tests: e2e `tests/e2e/poker-continuity.spec.ts` (moderator tab closed, co-moderator opens a new round, moderator link on another device) on phone and desktop; a board phase case in `estimation-people.spec.ts`'s style.
- Docs: user guide `poker.md` and `estimate.md`, help dialog line.
