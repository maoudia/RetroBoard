# Proposal

## Why

Owner feedback (2026-12-21): "Try it solo" opens an empty board, so a visitor does not see what a real retro looks like. The owner wants a toggle that fills the solo board with a concrete example.

## What Changes

- **A demo toggle.** Next to "Try it solo" a `ToggleSwitch` "Show an example" (off by default, remembered on this device). When on, the solo board opens prefilled with a realistic retro in the visitor's language: a template's columns, about a dozen ideas from several fictitious people, two groups, votes, two actions with owners, and the agenda at the vote phase.
- **Local and marked.** The example is built in the browser from fixed data through the ordinary commands (same engine, `board-session`: "One engine for solo and shared boards"), sends nothing, and the board shows a "Demo" mark with a "Start empty" action.
- What already works: solo mode runs fully in the browser with feature parity.

Out of scope: a guided tour (the user guide covers it), a demo for poker (`landing` keeps "Try it solo" for retros only), sharing a demo board.

Bounded contexts: Ideation, Voting, Action tracking, Facilitation (existing commands only), app layer for the fixture. No relay traffic.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `board-session`: solo mode can open with a demo example.
