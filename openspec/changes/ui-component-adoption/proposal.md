# Proposal

## Why

The design audit (2026-12-23) found that the shared primitives of `packages/ui` (ADR-0047) are built but the app does not use them: 6 of 8 have no production import, `.btn`, `.icon-btn` and `.mini-btn` are repeated about 540 times as global classes on hand-written `<button>` elements, icon buttons come in three sizes (28, 30, 44 px) side by side, z-index values and media widths are free-form (20 distinct z-index values, 18 distinct widths), and the guards cover font size, radius and hex colour only. Every shared concern is solved again per component, which is the source of the small CSS differences.

The owner asked (2026-12-25) for a reusable component system for every kind of element, to cut custom CSS. This change is that system: one table (`design.md`) says, for each kind of element, which component it is, what it replaces and where the migration stands.

## What Changes

- **Guards that only shrink** (group 1): the design-token tests count raw controls, primitive imports, literal z-index values, free-form breakpoints and local overrides of shared button classes; since group 8 they also count the hand-written twins of a shared component, the literals that have a token, and the lines of custom CSS, each against a baseline that can go down and never up.
- **z-index and tap-size tokens, documented breakpoints** (group 2).
- **One IconButton** (group 3).
- **Buttons, segmented choices, selects, badges and chips are the shared components** (groups 4 to 6): `Button` carries the look of `.btn` (variant, danger, size, block), `Segmented` replaces `.pick-seg`, `Select` replaces every native `<select>` markup, `Badge` replaces `.pill` and the count `.badge`, `Chip` replaces the toggle chips. Their look lives once in `packages/ui/src/controls.css`; the replaced CSS is deleted. `Segmented`, `Select` and `Toggle` are native elements, not Reka: Reka's menu costs 34 kB gzip and its radio group 12 kB, against a bundle budget with 0.2 kB of headroom (ADR-0055).
- **Missing tokens** (group 7): `--fw-semi`, `--fw-bold` and `--ring`; every literal `999px` radius, 600 or 700 weight, 0.15 / 0.25 / 0.4 s transition and focus ring uses them.
- Later groups (labelled toolbar button, menus and popovers, notices, dialogs, cards, lists and rows, layout, landing) stay open in `tasks.md`; each ships as its own pull request.

No visual redesign: the same look, made coherent. Where two copies of a look differed (the small chips of the team switcher and the cluster panel, the "custom" badge of the agenda), they now share one; those few places are listed in the pull request. No change to the wire format, storage or encryption.

Out of scope: the toolbar's labelled `.icon-btn`, `Dropdown`, the fixed popups, the hand-made dialogs, card and row layouts, the landing's dark mode. Bounded context: none (presentation only). Relay traffic: none.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-coherence`: guards on raw controls, z-index, breakpoints, local overrides, hand-written twins, token literals and custom CSS lines; one icon button with a 44 px touch area; buttons, choices, selects, badges and chips are shared components.
