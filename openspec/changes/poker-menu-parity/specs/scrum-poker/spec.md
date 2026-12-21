## ADDED Requirements

### Requirement: The room menu shares the board menu's items and icons
The poker room's overflow menu SHALL show the items it shares with a board's overflow menu (share, language, light or dark, density, zoom, attention and notifications, shortcuts and help, export, leave) with the same icons, words and order, built from one shared definition, followed by the room's own items. A test SHALL fail when a shared item differs between the two menus.

#### Scenario: Same icons
- **WHEN** a person opens the overflow menu of a board and of a poker room
- **THEN** each shared item has the same icon at its left, the same label and the same position in both

#### Scenario: Room items
- **WHEN** the moderator opens the room's menu
- **THEN** the deck and theme items come after the shared items, each with an icon

#### Scenario: A new board item
- **WHEN** a developer adds an item to the board's shared menu
- **THEN** it appears in the room menu too, or the parity test fails until it is marked board-only
