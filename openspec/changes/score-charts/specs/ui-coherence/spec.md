# ui-coherence Specification Delta

## ADDED Requirements

### Requirement: Charts are one family
Every bar, column, gauge and figure shown on screen SHALL use the shared rail, fill and tile, take its colours from the theme, and say its value as
text. The ends of a bar SHALL be round at any length.

#### Scenario: Another theme
- **WHEN** the theme of a board or a room changes
- **THEN** all its charts take the accent of that theme, on the same rail

#### Scenario: Assistive technology
- **WHEN** a screen reader reads a chart
- **THEN** it reads the label and the value of each row, and nothing of the drawing
