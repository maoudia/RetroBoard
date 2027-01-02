# ui-coherence Specification Delta

## ADDED Requirements

### Requirement: Empty places are drawn
An empty column SHALL show a drawing in its colour above its sentence, hidden from assistive technology.

#### Scenario: New board
- **WHEN** a board opens with no note
- **THEN** each column shows two blank notes of its colour

### Requirement: Shortcut hints stay beside the icons
The hint of a shortcut SHALL NOT cover the icon of its button.

#### Scenario: Toolbar on a laptop
- **WHEN** the toolbar shows its shortcut hints
- **THEN** no hint overlaps an icon
