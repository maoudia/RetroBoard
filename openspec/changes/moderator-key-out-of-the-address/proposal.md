# The moderator key leaves the address bar

## Why

The address of a poker room held the moderator secret for the moderator. A moderator who copied the address instead of pressing Invite gave
everybody their own seat and rights: in a test with five people, all five sat on one seat and each could reveal. The owner asked for the fix.

## What Changes

- The room keeps the full link sealed for its tab and leaves the participant link in the address (and in the history of the router).
- A reload still moderates; the library of this browser reopens the room as moderator; the share panel gives the moderator link for another device.
- Where the browser refuses sealed storage, the address keeps the key: hiding the only copy would lock the moderator out.

## Out of scope

- Boards (`/boards`): a copied address of a facilitator still carries the facilitator secret. People there keep a seat of their own.
- The syntax of the links (ADR-0042, ADR-0029): unchanged, old links still open.

## Impact

- Bounded context: access. `apps/web/app/poker/moderator-link.ts`, `pages/poker/room.vue`, `ShareDialog.vue`.
- No relay traffic. About 300 bytes of JavaScript.
