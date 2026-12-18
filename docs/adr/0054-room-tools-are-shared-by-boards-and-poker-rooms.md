---
status: accepted
date: 2026-12-18
decision-makers: Moncef Aoudia
---

# Room tools are shared by boards and poker rooms

## Context and Problem Statement

ADR-0042 made a poker room a second kind on the board's transport and said a room folds the content of its own kind only: a poker room folds poker bodies, a board folds board commands. A room now needs the chat, the timer, the talk turn, the presenter switch and the closing of the room that a board already has. The question is how to give them to a poker room without a second implementation. See the change `poker-in-retroboard` (design S4, task 6.1).

## Decision Drivers

* One product: no second chat, timer or talk turn (reuse first).
* The relay stays kind-agnostic and nothing is stored on our side (AGENTS.md hard rules).
* A board command that is board content (notes, columns, votes) must never act in a room.

## Considered Options

* A copy of each tool as a poker command.
* A short allowlist of board command types that both kinds fold.

## Decision Outcome

Chosen option: "A short allowlist of board command types that both kinds fold", because the board reducer already implements the tools and `Ledger.board` already exists in a poker room (empty of columns and notes). The list is `ROOM_TOOLS` in `packages/domain/src/access/ledger.ts`: `chat.post`, `chat.edit`, `chat.delete`, `chat.clear`, `timer.start`, `timer.pause`, `timer.reset`, `talk.assign`, `talk.end`, `talk.self`, `talk.done`, `presenter.set`, `settings.update` and `board.destroy`. The privileges are the board's: `timer.*`, `talk.assign` and `chat.clear` need the moderator (or everybody when the room lets everyone moderate); `board.destroy` needs the moderator always. Any other board command in a poker room, and any poker body in a board, is still ignored by every replica.

This refines the content rule of ADR-0042 and does not reverse its decision: the kind stays in the genesis, estimation stays its own bounded context and the relay stays kind-agnostic.

### Consequences

* Good, because the chat panel, the timer and the talk banner work unchanged over the room's ledger.
* Good, because a new tool is one line in the list and a test.
* Bad, because a poker ledger carries board settings it does not use; they are ignored by the room.

## More Information

ADR-0042; change `poker-in-retroboard`; revisit when `board-estimation-phase` lets poker bodies into a board.
