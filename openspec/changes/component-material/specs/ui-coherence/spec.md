# ui-coherence Specification Delta

## ADDED Requirements

### Requirement: One material for every control
Surfaces that hold content, places to choose in, chosen choices and the main action SHALL take their look from the shared material tokens, derived from the colours of the theme in light and in dark. A theme SHALL NOT set these tokens itself.

#### Scenario: Another theme
- **WHEN** the facilitator changes the theme of the board
- **THEN** the bars, columns, menus and segmented controls keep the same material in the colours of that theme, and their text stays readable in light and dark

### Requirement: The chosen one is a raised chip
In a group of exclusive choices the chosen one SHALL be a chip raised in the hollow of the group, and an icon button that is on SHALL look the same. An underline or an accent fill SHALL NOT mark a chosen choice in a segmented group.

#### Scenario: Library filters
- **WHEN** a visitor opens "My boards" and chooses "Archived"
- **THEN** "Archived" is raised in its group, and only the main action of a row is filled with the accent

### Requirement: Bars float
The toolbar of a board and the sticky actions of a page SHALL be separate surfaces with a margin around them, without a full-width opaque strip behind them, and SHALL NOT hide the content when it is scrolled to its end.

#### Scenario: Creating a poker room
- **WHEN** a visitor opens the start page of Scrum Poker
- **THEN** "Create the room" floats at the foot of the form and the background of the page shows around it
