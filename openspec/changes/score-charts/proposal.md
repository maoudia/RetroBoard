# One family of charts, and a poker table that breathes on a phone

## Why

On an iPhone the owner sees a poker reveal made of parts that do not belong together: a thin half circle with a tiny figure, one bar stretched over
the whole card with crushed ends, a card that floats above it, a table stuck under the bar of the room, an avatar under the edge of its card and
snow falling over the figures. Each chart of the product draws its own bar. maoudia.com has one material: a hollow rail, a lit fill, a bead.

## What Changes

- One set of charts for the whole product, in `packages/ui/src/charts.css`: rail, bar, column, gauge with a bead, figure tile. Poker results, votes
  and insights of a retro, estimation report, talk time and passcode strength use it.
- The cards played are columns standing on their card: the height is the count, one vote is never a bar across the screen.
- The gauge, its words and the figures sit together at the top of the results; the estimate to keep is at the foot.
- On a phone the table has room under the bar, a seat has room between the avatar and the card, and the empty seat is a card like the others.
- The atmosphere of a theme (snow, leaves) is behind the room, never over a figure.

## Out of scope

- The calculation of the figures, and the charts of exported files (they are printed on white paper with their own sheet).

## Impact

- Bounded contexts: none (presentation). `packages/ui/src/charts.css`, `ChartBars.vue`, `ChartGauge.vue`, `PokerResults.vue`, `table.css`. No relay traffic.
