## ADDED Requirements

### Requirement: An absent moderator is said, and the way on is shown
When the device that opened the current round has been away for 30 seconds, every participant's hint SHALL say so in words. A moderator other than the opener SHALL be offered "Start a new round" with the sentence that the round in progress is lost because its votes are sealed to the absent device. The room SHALL NOT hand the round key to anyone, SHALL NOT change roles by itself, and SHALL keep the opener's return working unchanged.

#### Scenario: The moderator's tab is closed mid-round
- **WHEN** the opener closes the tab after two of three voters played
- **THEN** after 30 seconds the voters read that the moderator is away, and a co-moderator, if there is one, can start a new round

#### Scenario: Nobody else can continue
- **WHEN** the room has one moderator and the moderator is away
- **THEN** the voters read that only the moderator, or the moderator link on another device, can continue

#### Scenario: The moderator returns
- **WHEN** the opener reopens the room on the same device
- **THEN** the hint disappears, the own card is still selected and the reveal works with every card

### Requirement: The moderator link is offered before it is needed
Once per room, on the moderator's device, the share panel and the first reveal SHALL say that the moderator link brings the moderator role back on another device and offer to copy it. No new secret SHALL be created and the participant link SHALL never carry it.

#### Scenario: One reminder
- **WHEN** the moderator dismisses the reminder
- **THEN** it does not come back in that room on that device

### Requirement: A device that cannot keep the room says so
When the device refuses to store the room (quota, private mode), the room page SHALL say in words that a reload will not bring it back and offer the existing "Save a file" action.

#### Scenario: Storage refuses
- **WHEN** writing the local copy fails
- **THEN** a visible message says so and the room keeps working for the session
