# Proposal

## Why

The pull request gate took 19 to 28 minutes per shard and the nightly ran every spec at eight screen widths (9,496 executions for 1,187 tests), most of them asking the same question of the same CSS class. The nightly also failed on a Firefox-only scroll difference in the options dialog.

## What Changes

- **Device classes, not pixel widths.** One Playwright project per class (phone, tablet, tv) runs the layout specs listed in `tests/e2e/layout.json`; desktop Chromium, Firefox and WebKit run everything. The w360 and w1440 projects go, w768 becomes `tablet`. Near-identical widths inside specs collapse to one per class.
- **Faster gates.** The core gate runs in six shards; the required "Playwright (chromium 1/2|2/2)" checks become gate jobs; a documentation-only pull request skips the browser work; the workerd run is a short encryption and sync run.
- **Mode escape keeps its place** in every browser (scroll moved by the component, not by browser anchoring).

No test, coverage floor, mutation threshold or security scan is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-modes`: the mode escape button keeps its place on screen.
