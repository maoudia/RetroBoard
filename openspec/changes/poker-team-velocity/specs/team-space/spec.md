## ADDED Requirements

### Requirement: A team remembers its velocity
A team in the local team space SHALL keep a velocity in points per workday and its on/off switch, on at 1 point per workday when never set. It SHALL stay in the sealed workspace, travel only through the encrypted vault, and be the starting value of every poker room started for that team.

#### Scenario: Remembered
- **WHEN** a moderator sets 1.7 points per workday for the team and starts a new room a week later
- **THEN** the new room starts at 1.7 points per workday

#### Scenario: An older team
- **WHEN** a team saved before this change starts a room
- **THEN** the room uses 1 point per workday with the conversion on
