## ADDED Requirements

### Requirement: The mode escape keeps its place on screen
Switching between simple and advanced from the escape button SHALL keep the button where it is on screen, in every supported browser, whatever the browser does with scroll anchoring.

#### Scenario: Groups appear above the button
- **WHEN** the button is pressed in an open options dialog and advanced groups appear above it
- **THEN** the dialog scrolls by the height added so the button has not moved on screen
