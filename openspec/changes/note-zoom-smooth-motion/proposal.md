# Proposal

## Why

Owner feedback (2026-12-21, "sloth" read as smooth): the note zoom (`presentation`: "Zoom on a note") appears and disappears abruptly, and stepping between ideas jumps. The owner wants a smooth animation.

## What Changes

- **Grow from the note.** Opening the zoom grows the card from the note's place on the board to the centre while the board dims; closing shrinks it back to the note.
- **Glide between ideas.** Previous and next slide the card in the direction of travel with a short cross-fade.
- **Smooth zoom level.** The note zoom level (80% to 150%, `note-presentation`) eases between steps instead of jumping.
- **Restraint.** Each motion lasts under 400 ms, uses transform and opacity only, never moves text being read, and none plays when the person prefers reduced motion, matching "Motion with restraint".

Out of scope: pinch to zoom, animations elsewhere.

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `presentation`: the zoom opens, closes and steps with motion.
- `note-presentation`: zoom level changes ease.
