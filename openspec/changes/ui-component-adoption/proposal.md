# Proposal

## Why

The design audit (2026-12-23) found that the shared primitives of `packages/ui` (ADR-0047) are built but the app does not use them: 6 of 8 have no production import, `.btn`, `.icon-btn` and `.mini-btn` are repeated about 540 times as global classes on hand-written `<button>` elements, icon buttons come in three sizes (28, 30, 44 px) side by side, z-index values and media widths are free-form (20 distinct z-index values, 18 distinct widths), and the guards cover font size, radius and hex colour only. Every shared concern is solved again per component, which is the source of the small CSS differences.

## What Changes

- **Guards that only shrink** (task group 1): the design-token tests also count raw controls, primitive imports, literal z-index values, free-form breakpoints and local overrides of shared button classes, each against a baseline that can go down and never up.
- **z-index and tap-size tokens, documented breakpoints** (group 2): `--z-*` and `--tap` tokens; every `@media` width converges on 600, 1024, 1600 and 2400 px (`docs/design-system.md`). The toolbar and the phone sheet change layout at the same width.
- **One IconButton** (group 3): one size scale (md and sm), a touch area of at least 44 px on coarse pointers, and `.mini-btn`, `.hit`, `.ico-btn`, `.sheet-btn` and the header icon buttons use it.
- Later groups (labelled Button per area, Select and Menu, notices, dialogs, landing) stay open in `tasks.md`; each ships as its own pull request.

No visual redesign: the same look, made coherent. No change to the wire format, storage or encryption.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-coherence`: guards on raw controls, z-index, breakpoints and local overrides; one icon button with a 44 px touch area.
