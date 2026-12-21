## ADDED Requirements

### Requirement: A room theme change applies without reload
A theme chosen by the moderator of a poker room, and a variant chosen by a participant, SHALL apply on every open screen of the room within one second of the event arriving, without a reload and without losing the seat, the own card or the open dialog.

#### Scenario: Moderator changes the theme mid-round
- **WHEN** the moderator picks Noel while two participants have played a card
- **THEN** both participants see the room in Noel within one second, without a reload, and their cards stay sealed and played

#### Scenario: Variant
- **WHEN** a participant switches to dark
- **THEN** their screen turns dark at once and nobody else's changes
