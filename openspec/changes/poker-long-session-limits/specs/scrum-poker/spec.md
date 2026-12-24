## ADDED Requirements

### Requirement: Limits are said, never silent
A room SHALL tell the moderator, in words, when its round budget (`MAX_ROUNDS`) is nearly used (90 %) and when it is used, and SHALL disable the actions that would open a round at the limit with the reason beside them. The estimation phase of a board SHALL do the same.

#### Scenario: The round budget runs out
- **WHEN** a room has 199 rounds and the moderator reveals the 199th
- **THEN** the status line says one round is left, and after the 200th the dock says the round budget is used and offers "Continue in a new room" and the export, and "Vote again" is disabled

### Requirement: A full room can continue elsewhere
At the round limit the room SHALL offer to continue the undecided stories in a new room, with a confirmation, or to export the session. A paste or an import over the story limit SHALL say how many lines were kept and how many were left out before anything is added.

#### Scenario: Continue in a new room
- **WHEN** the moderator confirms "Continue in a new room" with 12 stories still without an estimate
- **THEN** a new room opens with those 12 stories, no ballots and no estimates, and the old room still opens and exports

#### Scenario: A paste over the limit
- **WHEN** a moderator pastes 250 lines into a room that has no story
- **THEN** the field says that 200 lines fit and 50 would be left out, and the 50 are never dropped without that sentence

#### Scenario: Not by colour alone
- **WHEN** the limit notice is shown
- **THEN** it is text in the panel and is announced politely to assistive technology
