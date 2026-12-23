# Proposal

## Why

Owner feedback (2026-12-21): on phones there is no table at all (the seats are a grid), and the owner prefers a rectangular table to the oval one. A rectangle also fits a portrait phone and a wide screen better than an ellipse and needs no trigonometric CSS.

## What Changes

- **A rectangular table everywhere.** On every width the seats sit around a rounded rectangle (the product's `--r-*` radius), with the round and the primary action in its middle.
- **Phones (under 600 px).** A narrow portrait table with seats on its left and right long sides (and the overflow on the top edge), the person's seat at the bottom, still within "One viewport on a phone" and "The hand lives in the thumb zone".
- **Larger screens.** Seats on all four sides, distributed in join order, the person at the bottom centre; up to 20 seats never overlap or leave the stage.
- **Simpler CSS.** CSS grid areas replace the trigonometric placement, so no fallback grid is needed.

Out of scope: a choice between oval and rectangle (one look keeps the product simple; listed as an open question), drag to reorder seats.

Bounded contexts: presentation layer of Estimation only. No domain, protocol or relay change; no free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scrum-poker`: the table is a rectangle on every screen, phones included.
