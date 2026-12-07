## ADDED Requirements

### Requirement: Post-quantum link
A board created after this change SHALL have a link whose room key and facilitator secret are 256 random bits, in a positional syntax that starts with `q=`, with the same optional parameters as the compact syntax. The content key SHALL be derived with HKDF-SHA-384 under its own label. Older clients SHALL refuse a `q` link as invalid, and links of the old syntaxes SHALL keep opening their boards unchanged.

#### Scenario: New board
- **WHEN** a facilitator creates a board
- **THEN** the link starts with `q=`, carries 256-bit secrets, and the relay learns the room id only

#### Scenario: Old link
- **WHEN** a person opens a link made before this change
- **THEN** the board opens as before, with its old keys and its old signatures

#### Scenario: Old client, new link
- **WHEN** a client of an earlier version opens a `q` link
- **THEN** it says the link is invalid and does not connect

### Requirement: Hybrid hand-offs
On a `q` board every hand-off that seals something to a participant (the link given to someone who joins by code, the new link of a move) SHALL be sealed to that participant's hybrid key (X25519 and ML-KEM-1024). A participant SHALL advertise its key as a key id with the bundle made available once at join, and the bundle SHALL be checked against the id before anything is sealed to it.

#### Scenario: Join by code
- **WHEN** Bob joins a `q` board with a code and Alice approves
- **THEN** the board link reaches Bob sealed to his hybrid key, the relay sees only opaque envelopes, and a recording of the exchange does not open with a quantum computer

#### Scenario: Move to a fresh link
- **WHEN** the facilitator moves a `q` board to a fresh link
- **THEN** each remaining participant gets the new link sealed to their hybrid key and signed by the lead facilitator, and no removed participant's key opens any hand-off

#### Scenario: Key swapped
- **WHEN** a bundle does not hash to the id that was advertised
- **THEN** nothing is sealed to it and the participant is shown as unable to receive the link

#### Scenario: Safety number
- **WHEN** a join by code shows the safety number
- **THEN** the number commits to the SHA-384 of the whole bundle

### Requirement: Floor of a post-quantum board
A `q` board SHALL accept only hybrid hand-offs and SHALL ignore the X25519-only key of any participant for hand-offs, so that an attacker who strips or replaces an advertised key cannot make the board fall back to a classical exchange.

#### Scenario: Classical key advertised
- **WHEN** a participant of a `q` board advertises only an X25519 key
- **THEN** that participant receives no hand-off and the facilitator is told to ask them to update

### Requirement: Upgrade of an existing board
A facilitator SHALL be able to move a board of an old syntax to a post-quantum link through the existing move to a fresh link: the new link is a `q` link, the history, authors and votes carry over under the signing domain of the first room (ADR-0035), and the board is described as post-quantum only from then on, with the events written before the move named as signed with the earlier algorithm.

#### Scenario: Upgrade offered
- **WHEN** a facilitator opens the encryption indicator of a board with a 128-bit key
- **THEN** it says the board is encrypted, not post-quantum, and offers the move

#### Scenario: Nothing changes without a person
- **WHEN** a board of an old syntax is used for months
- **THEN** it is never upgraded, moved or rewritten without a facilitator's action

## MODIFIED Requirements

### Requirement: Shield for encryption state
The encryption state SHALL be shown as a shield icon, with the explanation available on hover, focus and tap, instead of a long sentence. A `q` board SHALL be shown with a distinct post-quantum state of the shield, named "Post-quantum encrypted" in French and English in its accessible name, tooltip and explanation; the explanation SHALL say in one sentence what is post-quantum on this board and in one sentence what is not yet (the signatures, until the signature group ships). A board of an old syntax SHALL keep the existing states and SHALL never show the post-quantum state.

#### Scenario: Explanation on demand
- **WHEN** a user taps the shield
- **THEN** a short explanation of the protection (or its absence) is shown

#### Scenario: Post-quantum board
- **WHEN** a participant opens a `q` board
- **THEN** the shield shows the post-quantum state, its accessible name is "Post-quantum encrypted", and the explanation lists what is covered and what is not yet

#### Scenario: Old board
- **WHEN** a participant opens a board made before this change
- **THEN** the shield shows the state it showed before and never the post-quantum one
