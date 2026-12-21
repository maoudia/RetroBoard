# Proposal

## Why

Owner feedback (2026-12-21): on mobile devices the styling is broken in places (elements and shadows misplaced or clipped). The owner will send screenshots; they are **not available yet** and are the main open input of this change. `responsive-layout`, `mobile-board` and `scrum-poker` ("One viewport on a phone") already set the targets; this change adds a measurable guard and fixes what it finds.

## What Changes

- **A mobile visual guard.** An e2e pass over the board, the poker room, the start pages and the dialogs at 360x640, 390x844 and 412x915 that fails on horizontal page overflow, an element outside the viewport that is not in a scroller, a clipped focus ring or a box shadow cut by an `overflow: hidden` parent, and text under the minimum size.
- **Fixes from the owner's screenshots and the guard**, each with a test, using only the shared tokens (`--sp-*`, `--r-*`, `--fs-*`, theme elevations).
- **Shadows on phones** use the lighter elevation tokens so they are not clipped or heavy on small screens.

Out of scope: a redesign; tablet and TV layouts (already covered); fixes nobody can reproduce without the screenshots are deferred.

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `responsive-layout`: a guard against overflow and clipped shadows on phones.
