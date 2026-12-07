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
