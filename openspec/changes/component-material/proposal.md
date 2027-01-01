# Proposal

## Why

`maoudia-brand-family` gave the brand pages the material of maoudia.com and left the product behind: bars are opaque strips with a border, a chosen choice is sometimes an underline, sometimes a tint and sometimes a fill, fields and buttons have different heights, and dialogs are flat. The owner asks for the same quality inside the product.

## What Changes

- **Four surfaces for every control**: plate, hollow, chip and key, as tokens derived from the colours of each theme, in light and dark.
- **Bars float**: the board toolbar, the bar of the other pages, the phone tab bar and the sticky actions are plates with a margin, not strips.
- **The chosen one is always a raised chip** in a hollow: segmented controls, steps of the creation page, library filters, export destinations, pressed icon buttons.
- **Fields, selects and buttons share one capsule shape and one height**; columns, menus, dialogs, toasts and cards are plates.
- **Studio boards stand under the sky of the brand**; the other themes keep their own background and take the material in their own colours.

Out of scope: layout, order and wording of the controls, the notes, the poker table, a new theme.

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-coherence`: one material for every control, and one look for the chosen one.
