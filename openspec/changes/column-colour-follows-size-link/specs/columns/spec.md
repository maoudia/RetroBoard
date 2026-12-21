## ADDED Requirements

### Requirement: The all-columns link applies colour too
While the all-columns link is on, a facilitator's "colour all ideas" choice in any column's menu SHALL recolour the ideas of every visible column for everyone; while it is off, it SHALL recolour that column only. The link's label SHALL say that it applies to size and colour.

#### Scenario: Linked colour
- **WHEN** the link is on and the facilitator picks yellow in the Stop column's "colour all ideas"
- **THEN** every idea of every visible column turns yellow for every participant, and the toast gives the number of ideas and columns

#### Scenario: Unlinked colour
- **WHEN** the link is off and the facilitator picks yellow in the Stop column
- **THEN** only the Stop column's ideas turn yellow

#### Scenario: Hidden column
- **WHEN** a column is hidden for everyone and the facilitator colours all ideas with the link on
- **THEN** the hidden column's ideas keep their colour
