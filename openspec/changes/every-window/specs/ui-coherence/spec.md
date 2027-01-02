# ui-coherence Specification Delta

## ADDED Requirements

### Requirement: Windows use the screen
A window made of many groups SHALL show them side by side from 1024 px wide. On a phone a window SHALL take at least 95% of the width, and no window
SHALL scroll sideways.

#### Scenario: Options on a laptop
- **WHEN** a facilitator opens the options on a screen 1280 px wide
- **THEN** the window is more than 1000 px wide and its groups are in at least two columns

#### Scenario: Profile on a phone
- **WHEN** the profile is open on a phone of 390 px and lists boards with long names
- **THEN** nothing goes out of the window

### Requirement: Names are shown in full where a second line does
The names of decks, themes and boards SHALL go to a second line before they are cut.

#### Scenario: A deck on a phone
- **WHEN** the gallery shows "Modified Fibonacci" on a phone
- **THEN** the whole name is readable

#### Scenario: A board on a small laptop
- **WHEN** a board is open from 1280 px wide with every tool on show
- **THEN** the tools give up their labels before the name of the board gives up its place

### Requirement: No press is lost while a page loads
A button pressed before a page answers SHALL act once, as soon as it does.

#### Scenario: Profile on a slow connection
- **WHEN** a visitor presses the profile button while the code of the page is still loading
- **THEN** the profile opens when the page is ready, and stays open
