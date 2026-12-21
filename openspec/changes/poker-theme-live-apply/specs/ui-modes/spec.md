## ADDED Requirements

### Requirement: Poker theme choice matches the board's in both modes
The poker start page and the poker room options SHALL offer the board's theme picker, with the same themes, previews and animation choice as a board, in simple mode and in advanced mode.

#### Scenario: Simple mode
- **WHEN** Alice starts an estimation in simple mode
- **THEN** she can pick the theme with the same picker as when creating a board

#### Scenario: Advanced mode
- **WHEN** Alice opens the room options in advanced mode
- **THEN** the theme section is the board's picker, read-only for a participant without moderation rights
