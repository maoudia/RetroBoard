# responsive-layout Specification Delta

## ADDED Requirements

### Requirement: The keyboard of a phone never breaks the screen
While a person types on a phone, the field and its buttons SHALL stay in view above the keyboard, whether the browser shrinks the page for the
keyboard or not. When the keyboard goes, a board or a poker room SHALL fill the screen again with no action.

#### Scenario: A browser that shrinks the page
- **WHEN** a person writes an idea in a browser that makes the page smaller for the keyboard
- **THEN** the field is fully visible just above the keyboard

#### Scenario: After typing
- **WHEN** the keyboard closes
- **THEN** the board is as high as the screen and starts at its top

### Requirement: A note on a phone is compact
The author, the votes, the lock and the menu of a note SHALL share one line on a phone of 390 px with two notes side by side.

#### Scenario: Votes opened early
- **WHEN** a facilitator has opened the votes during the writing phase
- **THEN** the lock has the size of the vote button and the menu stays on the same line
