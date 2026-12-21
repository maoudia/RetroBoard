# Proposal

## Why

Owner feedback (2026-12-21): teams want a deck that counts one point at a time ("1 2 3 5 6 7 8 etc", read as a linear scale) and the time deck jumps from 3 days to 1 week, missing 4 and 5 days.

## What Changes

- **A linear deck.** An eighth preset, "Linear", with the scale cards 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and the "?" and split special cards, in the Peaks look (the look already scales by rank), placed after powers of two in the gallery.
- **4 and 5 days.** The time deck becomes 1h, 2h, 4h, 1d, 2d, 3d, 4d, 5d, 1w, 2w.
- What already works: a moderator can already build any of these as a custom deck in the deck builder and save it as the team default; this change only makes them presets.

Out of scope: a new card look, changing the other presets.

Bounded contexts: Estimation (preset data). No protocol change: a room carries its full deck in its events, so older clients read the new decks. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scrum-poker`: eight deck families; the time deck has 4 and 5 days.
