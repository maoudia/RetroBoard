# Living visuals: a real poker table and drawings for empty places

## Why

The poker room worked but looked like a form: a small flat box for the table, seats in white rectangles, cards in a list, messages printed
over the seats, and a large empty page around it. On a phone the corners of a card covered its value. On a board, an empty column was one line
of text, and the shortcut hints of the toolbar covered the icons. The owner asked for a stable poker room and for more visuals in the product.

## What Changes

- The table is a cloth in the colour of the theme, at the depth of night, with the round written on it on every screen.
- A seat is a card standing at the table with a name plate; the highest and the lowest card are outlined; the hand is held in an arc on a laptop.
- When everyone agrees, one sweep of light crosses the table and the cards hop, once (nothing with reduced motion).
- The table keeps its place between the vote and the reveal, and the messages of a room never cover it.
- An empty column shows two blank notes of its colour.
- The shortcut hints stay clear of the icons.

## Out of scope

- The link of the moderator in the address bar (whoever opens it takes the moderator's seat): a security decision for the owner.

## Impact

- Bounded contexts: none (presentation). `packages/ui/src/table.css`, `PokerHand.vue`, `pages/poker/room.vue`, `KeyCap.vue`.
- Budget: no relay traffic, no new asset, about 50 bytes of JavaScript.
