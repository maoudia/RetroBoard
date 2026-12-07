## ADDED Requirements

### Requirement: Sealed ballot on a post-quantum board
On a `q` board the sealed ballot SHALL be sealed to a hybrid ballot key (X25519 and ML-KEM-1024) derived from the facilitator secret, so that a vote recorded today cannot be opened later by a quantum computer, and the size of one sealed vote SHALL stay within the message limit of the protocol.

#### Scenario: Recorded ballots
- **WHEN** someone who recorded every envelope of a sealed round obtains the link and a quantum computer later
- **THEN** individual votes remain unreadable, because they are sealed to a hybrid key that the link does not give

#### Scenario: Any facilitator device tallies
- **WHEN** the facilitator opens the board on a second device with the facilitator link
- **THEN** the same ballot key is derived and the round can be tallied
