## Why

Creating a board or a Scrum Poker room hides its primary action. At 768, 1280 and 1440 px the "Create the board" and "Create the room" buttons sit 1400 to 3000 px down the page, below the theme gallery and the format list; in advanced mode the Next button is below the fold at every size and, on a phone, the six step chips wrap onto several lines. On a phone the queue ("File") modal sheet of an estimation phase covers the Reveal button. The audit report is in the pull request.

## What Changes

- The creation actions stick to the bottom of the screen at every width: simple retro (Create), advanced retro (one bar: Back, then Next, then Create on the last step), poker creation and the poker start page.
- The advanced stepper is one line on a phone: six numbers, only the current step keeps its name.
- On a phone the estimation queue is a section of the page, under the table, instead of a modal sheet, so it never covers Open, Reveal or the exits.
- A compact e2e spec asserts, for each creation journey at 390x844 and 1280x720, that the primary action is in the viewport, not covered and clickable.

## Capabilities

### Modified Capabilities
- `responsive-layout`: the primary action of a creation screen is always visible.

## Impact

`BoardSetupForm.vue`, `pages/new.vue`, `poker/PokerStep.vue`, `estimation/Phase.vue`; one e2e spec; no domain, protocol or storage change.
