# Proposal

## Why

Owner feedback (2026-12-21): the column menu has an all-columns link that applies a predefined size to every column (`columns`: "Column size"), and a facilitator can colour every idea of one column (`ColumnMenu` "colour all"). When the link is on, the owner expects the colour choice to apply to every column too.

## What Changes

- **The link covers colour.** While the all-columns link is on, "Colour all ideas" in a column's menu recolours the ideas of every visible column; with the link off it keeps recolouring that column only.
- **Same privilege and wording.** It stays a facilitator action (it changes the board for everyone, unlike size, which is local), the confirmation toast counts the ideas and columns, and the link's label says it applies to size and colour.
- What already works: linked sizes, colour all for one column, the eight sticky-note colours.

Out of scope: a default colour per column for new ideas; recolouring hidden columns.

Bounded contexts: Ideation (existing `recolorNote` commands). One event per recoloured note, as today; a 60-idea board sends at most 60 small events once, within the free-plan budget.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `columns`: the all-columns link also applies the colour-all choice.
