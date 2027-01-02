# The facilitator key leaves the address bar of a board

## Why

The address of a board held the facilitator secret for its facilitator: a copied address gave facilitator rights to whoever opened it. Poker rooms
were fixed by `moderator-key-out-of-the-address`; the owner asked for the same on boards.

## What Changes

- The facilitator's tab keeps the full link sealed and leaves the participant link in the address and in the history of the router.
- A reload, the back button, another tab of the same browser and the library keep the role: the browser finds the link in its sealed library.
- For another device or another person, the share panel gives the facilitator link, as before (Advanced in simple mode).
- Where the browser refuses sealed storage, the address keeps the key.

## Out of scope

- The syntax of the links (ADR-0029, ADR-0053): unchanged, links already sent keep working.

## Impact

- Bounded context: access. `apps/web/app/utils/role-link.ts` (shared with the poker room), `adapters/tab-storage.ts`, `pages/boards.vue`.
- No relay traffic. About 400 bytes of JavaScript.
