# Proposal

## Why

Owner feedback (2026-12-21): the poker room's menu does not have the same icons and shared options as a board. `scrum-poker` already requires "Same menus" (the same `Dropdown`, same language and light-or-dark items in the same order) and "The room has the product's tools"; the gap is that the items, their icons and their grouping are not the board's.

## What Changes

- **One menu definition.** The board's overflow menu items that make sense in a room (share/invite, language, light or dark, density, zoom, attention and notifications, shortcuts and help, export, leave) come from one shared list with their icons (the shared icon set, icon at the left of every labelled item as `themes` requires). The poker menu adds only its own items (deck, velocity when `poker-team-velocity` lands, theme for the moderator).
- **Same order, same icons, same words** on both surfaces; a phone shows the same bottom sheet.
- What already works: the menu is already the shared `Dropdown` and a bottom sheet on a phone.

Out of scope: board-only items (columns, voting, agenda, grouping) in the room.

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scrum-poker`: the room menu shares its items and icons with the board's.
