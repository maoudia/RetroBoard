# ui-modes Specification

## Purpose
Simple and Advanced modes: one personal preference that decides which options the creation page, dialogs and profile show.

## Requirements

### Requirement: Same modes on every set-up surface
The creation page, the board set-up page and its invite step SHALL offer the simple and advanced switch and apply the same rules.

#### Scenario: Set-up page
- **WHEN** the facilitator opens the set-up page of a new board
- **THEN** the switch is shown and advanced reveals the same options as on the creation page

### Requirement: Themes in simple mode
Theme selection SHALL be available in simple mode.

#### Scenario: Simple creation
- **WHEN** Alice creates a board in simple mode
- **THEN** she can pick the theme

### Requirement: Every voting column in advanced mode
In advanced mode the vote setting SHALL be listed for every column of the board.

#### Scenario: Five columns
- **WHEN** the facilitator opens the options of a five-column board in advanced mode
- **THEN** five vote switches are listed, one per column

### Requirement: Mode switch uses shared button style
The Simple / Advanced switch SHALL use the same button style as the rest of the application, without a dedicated outline.

#### Scenario: Visual consistency
- **WHEN** the switch is displayed next to other toolbar buttons
- **THEN** it has the same radius, border and focus ring as they do

### Requirement: Celebrations switch in advanced mode
Advanced mode SHALL offer a personal setting to turn the done celebration off, on by default and synced with the other preferences. Simple mode SHALL keep the celebration on and SHALL NOT show the setting.

#### Scenario: Turn it off
- **WHEN** a participant in advanced mode switches celebrations off
- **THEN** no celebration plays for them on any board, and other participants are not affected

#### Scenario: Simple mode
- **WHEN** a participant uses simple mode
- **THEN** the setting is not shown and the celebration plays as usual

### Requirement: Progress bar switch at creation
The creation page SHALL show a "Show the progress bar" switch, on by default, in simple and in advanced mode.

#### Scenario: Simple mode
- **WHEN** Alice opens the creation page in simple mode
- **THEN** the switch is shown, on, with a one-line hint of what it controls

#### Scenario: Advanced mode
- **WHEN** Alice switches to advanced mode
- **THEN** the switch is shown at the same place with the same state

### Requirement: Phase switches in advanced mode only
Advanced mode SHALL show the per-phase capability switches in the board options and in the creation agenda editor. Simple mode SHALL show no capability switch, SHALL apply the recommended preset of every phase, and SHALL keep the single choice of phase rules on or off.

#### Scenario: Simple mode
- **WHEN** a facilitator opens the options of a board in simple mode
- **THEN** no per-phase switch is shown and every phase follows its recommended preset

#### Scenario: Advanced mode
- **WHEN** a facilitator opens the options in advanced mode
- **THEN** a "Phases" section lists every phase with its switches, a "Reset to recommended" button and a plain-language summary of the running phase

#### Scenario: Switching modes
- **WHEN** a facilitator who customised phases in advanced mode returns to simple mode
- **THEN** the custom policy stays in force and a line says that the board uses a custom plan with a link to reset it

### Requirement: Simple mode is small and bounded
Simple mode SHALL show at most four control groups plus the create action on the creation page, at most six visible groups plus one collapsed destructive disclosure in the board options, at most seven rows in the profile, and at most nine tool buttons in view on the board toolbar besides the More menu, and these budgets SHALL be enforced by an automated test.

#### Scenario: Creation page
- **WHEN** a facilitator in simple mode opens the creation page
- **THEN** she sees the title, the theme, the format and the timed agenda switch, and the create button

#### Scenario: Board options
- **WHEN** a facilitator in simple mode opens the board options
- **THEN** she sees Retro, Votes, Access and Columns and format, and "Reset and delete" collapsed

#### Scenario: A control is added to simple mode
- **WHEN** a change adds a seventh row to the simple profile
- **THEN** the budget test fails naming the surface and the rows

#### Scenario: Nothing lost
- **WHEN** a user switches to advanced mode
- **THEN** every setting of the catalogue is reachable and keeps the value it had

### Requirement: Settings are classified by a rubric
Every setting and control SHALL be classified essential, occasional or expert from a recorded rubric, and only essential ones SHALL be shown in simple mode.

#### Scenario: A personal comfort setting
- **WHEN** the catalogue lists the profile density option
- **THEN** it is classified expert and shown in advanced mode only

### Requirement: A first board in three interactions
A facilitator SHALL be able to create a working board from the landing page using only defaults in at most three interactions, with the theme and format preselected, a timed agenda on and an automatic password.

#### Scenario: Defaults only
- **WHEN** a new visitor opens Create and presses Create without touching any field
- **THEN** a board with a password and a timed agenda opens after she enters her name

### Requirement: One-click escape hatch between modes
Every simple surface SHALL end with a button that shows all options in place, and advanced mode SHALL offer a button back to simple, without closing the dialog or losing any value, announcing the change to assistive technology and remembering the choice on the device.

#### Scenario: Show all options
- **WHEN** a facilitator presses "Show all options" in the open board options
- **THEN** the dialog stays open, the advanced groups appear, focus moves to the first new group and a polite announcement says how many options were added

#### Scenario: Remembered
- **WHEN** she reloads the page
- **THEN** the mode is still advanced

#### Scenario: Back to simple
- **WHEN** she presses "Back to simple"
- **THEN** the advanced groups disappear and the values she set keep applying

### Requirement: Search in advanced mode
In advanced mode the board options and the profile SHALL offer a search field that filters settings by label and hint, ignoring case and accents.

#### Scenario: Find by name
- **WHEN** a user types "densite" in the profile search
- **THEN** only the density setting and its group heading remain

#### Scenario: No match
- **WHEN** she types a word that matches nothing
- **THEN** "No setting matches" is shown with a button that clears the search

#### Scenario: Landmark and count
- **WHEN** the search has results
- **THEN** a polite live region announces the number of matching settings

### Requirement: Settings follow wording and layout rules
Labels SHALL be sentence case and verb-led when they act, hints SHALL be one line of at most 90 characters stating the consequence, simple mode SHALL contain no technical vocabulary, and every text SHALL fit at 360 px in French and English.

#### Scenario: Pseudo-locale
- **WHEN** the overflow test runs on the simple surfaces
- **THEN** no label or hint overflows at 360 px

### Requirement: A collapsed Reset and delete
Destructive board actions SHALL be grouped last and collapsed by default in simple mode, each still asking for confirmation.

#### Scenario: Opening the disclosure
- **WHEN** a facilitator opens "Reset and delete"
- **THEN** she sees reset votes, reset clock, reset board and delete the board, and each asks for confirmation

### Requirement: Secondary board tools in a More menu
In simple mode the board toolbar SHALL keep share, people, actions, chat, present, export, options, undo and profile in view and SHALL move history, redo, filter, activity, writing, the boards switcher and the light or dark toggle into a More menu, whose button shows the unread activity count. Controls that only appear to report a state (publish all drafts, do not disturb) SHALL stay in view. Advanced mode SHALL be unchanged.

#### Scenario: More menu
- **WHEN** a participant in simple mode opens More
- **THEN** she finds history, redo, filter, activity, writing, boards and light or dark, each with its label

#### Scenario: Keyboard
- **WHEN** a keyboard user opens More, then History inside it, and presses Escape
- **THEN** the history closes first and the More menu stays open

#### Scenario: Advanced unchanged
- **WHEN** the same participant switches to advanced
- **THEN** every toolbar button is in view as today

### Requirement: Poker theme choice matches the board's in both modes
The poker start page and the poker room options SHALL offer the board's theme picker, with the same themes, previews and animation choice as a board, in simple mode and in advanced mode.

#### Scenario: Simple mode
- **WHEN** Alice starts an estimation in simple mode
- **THEN** she can pick the theme with the same picker as when creating a board

#### Scenario: Advanced mode
- **WHEN** Alice opens the room options in advanced mode
- **THEN** the theme section is the board's picker, read-only for a participant without moderation rights
