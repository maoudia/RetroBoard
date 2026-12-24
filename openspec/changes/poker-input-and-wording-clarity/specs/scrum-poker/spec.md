## ADDED Requirements

### Requirement: A room speaks of a room
Presence toasts, the activity feed and nudges shown inside a poker room SHALL say "room", never "board", in French and in English, and a device sync nudge SHALL NOT appear while a round is open.

#### Scenario: A joiner
- **WHEN** a person joins a poker room
- **THEN** the toast and the activity line say they joined the room

### Requirement: Joining is calm
Presence toasts of a room SHALL name at most three people and group the rest as a count, and SHALL NOT cover the table of a phone for more than 4 seconds.

#### Scenario: Twenty join together
- **WHEN** 20 people open the link within a few seconds
- **THEN** the moderator sees one grouped line, not a list of 20 names

### Requirement: The table keeps every seat reachable
At 22 seats on every device class the moderator's own seat SHALL stay fully visible above the dock, and the round title SHALL NOT be cut in French or in English on a phone.

#### Scenario: Full table on a laptop
- **WHEN** a room has 20 voters and 2 observers on a 1280 by 800 laptop
- **THEN** every seat, including the viewer's own, is fully visible or reachable by scrolling the stage, and none sits under the dock
