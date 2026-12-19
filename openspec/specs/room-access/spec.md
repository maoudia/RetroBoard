# room-access Specification

## Purpose
Protects every board so that only people holding the link (and the passcode, when set) can read or change it, and so that the service itself cannot read board content.

## Requirements

### Requirement: Fragment key
The system MUST generate a random 256-bit room key for each board and MUST carry it only in the URL fragment of invitation links, so it is never sent to the server.

#### Scenario: Key not sent to the server
- **WHEN** a participant opens an invitation link
- **THEN** no HTTP request or WebSocket message sent by the browser contains the room key

### Requirement: Encrypted events
The system MUST encrypt and authenticate every board event in the browser before it leaves the device, binding the ciphertext to the room, the event id and its clock value.

#### Scenario: Relay observes ciphertext only
- **WHEN** a note "Deploy on Fridays" is published
- **THEN** the relay receives an envelope whose payload does not contain the note text in any encoding

#### Scenario: Tampered event
- **WHEN** an envelope is modified or replayed into another room
- **THEN** every participant rejects it and the board state is unchanged

### Requirement: Optional passcode
The system SHALL let the facilitator set a passcode at creation; participants MUST then provide both the link and the passcode to read the board.

#### Scenario: Wrong passcode
- **WHEN** a person opens the link and enters a wrong passcode
- **THEN** the board content is not shown and the person can retry

### Requirement: Facilitator capability
The system MUST accept privileged events (settings, phases, vote reveal, role delegation, agent invitations) only when signed with the board's facilitator key or a delegated co-facilitator key.

#### Scenario: Participant forges a phase change
- **WHEN** a participant without the facilitator key sends a "start voting" event
- **THEN** every participant ignores it

### Requirement: Authorship
The system MUST sign each participant's events with a per-session key and MUST accept edits and deletions of a note only from the key that published it.

#### Scenario: Edit by someone else
- **WHEN** a participant sends an edit for a note published by another session key
- **THEN** every participant ignores the edit

### Requirement: Passcode by default
The creation form SHALL propose a generated passcode by default, placed right under the board title in simple and advanced modes, and the person SHALL be able to regenerate it or type their own.

#### Scenario: New board
- **WHEN** Alice opens the creation form
- **THEN** a readable passcode is already filled in under the title and she can regenerate, reveal, copy or replace it

### Requirement: Passcode generator
In advanced mode the creation form SHALL offer a generator with length, character classes, look-alike exclusion and a passphrase mode, and SHALL show the estimated strength in bits.

#### Scenario: Long passphrase
- **WHEN** Alice picks a passphrase of 6 English words separated by dashes
- **THEN** the field holds 6 words joined by dashes and the meter shows more than 60 bits

### Requirement: No passcode is an informed choice
Creating a board without a passcode SHALL require an explicit confirmation that states the risks, and the board content SHALL remain end-to-end encrypted with the link key.

#### Scenario: Opt out
- **WHEN** Alice clears the passcode and creates the board
- **THEN** a confirmation explains that anyone holding the link can read and write the board, and the board is created only if she confirms

### Requirement: Remembered passcode
A passcode entered or created on a device SHALL be remembered with the local copy of the board, so the board reopens on that device without asking again until the copy expires or is forgotten.

#### Scenario: Reopen
- **WHEN** Bob joined with the passcode yesterday and reopens the link on the same browser
- **THEN** the board opens without the passcode prompt

### Requirement: Shield for encryption state
The encryption state SHALL be shown as a shield icon, with the explanation available on hover, focus and tap, instead of a long sentence. A `q` board SHALL be shown with a distinct post-quantum state of the shield. A board of an old syntax SHALL keep the existing states and SHALL never show the post-quantum state.

#### Scenario: Explanation on demand
- **WHEN** a user taps the shield
- **THEN** a short explanation of the protection (or its absence) is shown

#### Scenario: Post-quantum board
- **WHEN** a participant opens a `q` board
- **THEN** the shield shows the post-quantum state, named "Post-quantum encrypted" in French and English in its accessible name, tooltip and explanation

#### Scenario: Post-quantum explanation
- **WHEN** a participant reads the explanation of the shield on a `q` board
- **THEN** one sentence says what is post-quantum on this board and one sentence says what is not yet (the signatures, until the signature group ships)

#### Scenario: Old board
- **WHEN** a participant opens a board made before this change
- **THEN** the shield shows the state it showed before and never the post-quantum one

### Requirement: Join by code
A participant SHALL be able to join a live board from the landing page with a short code approved by a facilitator, and neither the relay nor a person who knows the code SHALL be able to obtain the board key by imitating the joiner.

#### Scenario: Knock
- **WHEN** Bob enters the code shown on the shared screen and Alice approves
- **THEN** Bob opens the board and the relay only saw the code, the room id and ciphertext

#### Scenario: Imitated knock
- **WHEN** a second request arrives with the name and safety number of a pending request
- **THEN** both are refused and Alice is told that someone tried to imitate a participant

#### Scenario: Number chosen after the fact
- **WHEN** a party who read Bob's request tries to produce a request with the same safety number
- **THEN** the number of its request differs, because it depends on a value the holder chose after the request was committed

### Requirement: Move to a fresh link
The system SHALL let the facilitator move a board to a new room and key, delivering the new link only to the participants who remain, with the board's history, authors and votes unchanged.

#### Scenario: Old link
- **WHEN** a removed participant opens the old link after the move
- **THEN** the board is closed for everyone who sees the closing and empty for anyone else: the new room, its key and its events are never theirs

#### Scenario: Same board, new room
- **WHEN** the facilitator moves the team to a fresh link
- **THEN** the remaining participants open the new link with the same notes, authors and votes, sealed under a new room key, and the new link names the signing room of the first (ADR-0035)

### Requirement: The new link reaches only the remaining participants
The system SHALL seal the new link to each remaining participant's own key and sign it with the lead facilitator's key, and SHALL NOT send it to a removed participant or accept it from anyone else.

#### Scenario: Removed participant excluded
- **WHEN** the facilitator removes participant X and moves the team to a fresh link
- **THEN** every hand-off in the old room is sealed to a remaining participant's key, none opens with X's key, and X's old room key opens nothing of the new room

#### Scenario: Forged hand-off
- **WHEN** a participant who is not the lead facilitator, or someone who only holds the old room key, sends a hand-off that points to another link
- **THEN** the other participants ignore it and stay on the board

#### Scenario: Participant offline during the move
- **WHEN** a participant is not connected when the facilitator moves the team
- **THEN** they are not sent the link, their old link opens the closed room, and the facilitator is told beforehand how many people are moved so the others can be sent the link with Share

### Requirement: Committed join only
Join by code SHALL accept only the committed exchange; a request that carries no commitment SHALL be refused.

#### Scenario: Plain request refused
- **WHEN** a request arrives without a commitment
- **THEN** the holder does not list it and the joiner is told to update the app

### Requirement: A room has a kind inside its encrypted log
Every room SHALL have a kind, `board` when none is named. The kind SHALL be a field of the signed genesis event, so it travels only inside the encrypted payload, SHALL be written once by the facilitator key and SHALL NOT change afterwards. The link fragment, the join code and the passcode SHALL be the same for every kind and SHALL NOT name it. Every replica SHALL fold a room by the rules of its kind and SHALL ignore, identically, an event that belongs to another kind.

#### Scenario: A poker room
- **WHEN** a person starts a poker room
- **THEN** its genesis names the kind `poker`, the link has the fragment of any room (room id and keys, optionally the passcode flag), and no field outside the encrypted payload says what the room is

#### Scenario: The kind cannot change
- **WHEN** a second genesis, or a later event, claims another kind for a room that already has one
- **THEN** every replica ignores it and the room keeps its kind

#### Scenario: A client that does not know the event
- **WHEN** a client of an earlier version receives an event of a kind it does not know
- **THEN** it keeps the event, passes it on to its peers, does not fold it, and offers to reload for the newer version

#### Scenario: A link opened on the page of another kind
- **WHEN** a poker link is opened on the board page, or a board link on the poker page
- **THEN** the page says which kind the room is and offers to open it on the right page, without joining it as the wrong kind

#### Scenario: A code opens a room of any kind
- **WHEN** a person joins by a short code held by a poker room
- **THEN** the room link that the holder seals to the joiner is followed to the poker room page, and a link to any other path is still refused

### Requirement: A board folds estimation commands during its estimation phase
A board SHALL fold the commands of the estimation body (the poker round commands and the queue commands) only while the running phase of its agenda is an estimation phase; at any other time, and in a poker room, every replica SHALL ignore them. The privileged ones SHALL be accepted only from the lead facilitator and the co-facilitators, even on a board that lets everyone facilitate, and a round SHALL be revealed only from the device that opened it.

#### Scenario: Outside the phase
- **WHEN** an estimation command reaches a board whose running phase is Vote
- **THEN** every replica ignores it

#### Scenario: Open board, privileged command
- **WHEN** a participant of an "Everyone facilitates" board sends a round start during the estimation phase
- **THEN** every replica ignores it, and the same participant's card is accepted

#### Scenario: The opener reveals
- **WHEN** a co-facilitator who did not open a round sends its reveal
- **THEN** every replica ignores it

#### Scenario: A poker room
- **WHEN** an estimation body is sent to a poker room
- **THEN** every replica ignores it

#### Scenario: Boards unchanged
- **WHEN** a board that never estimates is folded
- **THEN** its state is identical to the one the previous version folds, and the existing ledger and board tests pass unchanged

#### Scenario: Seating and cards are open
- **WHEN** a participant of an open board sends a seat and a card during the estimation phase
- **THEN** both are accepted

### Requirement: Snapshots never carry an open round
The signed snapshot of a board SHALL carry the queue, the flags, the estimates and, for each revealed round, its item, deck and verdict, and SHALL NOT carry the ballots of an open round, and no snapshot SHALL be cut while a round is open. The version of the fold rules SHALL be bumped so that a snapshot is trusted only by a client with the same rules.

#### Scenario: Mid-round joiner
- **WHEN** a person joins a board while a round is open
- **THEN** they see the table with who has voted and no card value, and they can play in the open round

#### Scenario: Version
- **WHEN** a client of the previous version meets a snapshot of the new version
- **THEN** it does not trust the snapshot and reads the history instead

### Requirement: Room tools are shared by both kinds of room
A poker room SHALL fold the commands of a short list of room tools exactly as a board does, with the same privileges: chat, the timer, talk time, the presentation announcement, the settings that mean something for a room and closing the room for good. Every other board command SHALL still be ignored in a poker room, and every poker command SHALL still be ignored in a board outside the estimation phase of `board-estimation-phase`.

#### Scenario: Chat in a room
- **WHEN** a participant of a poker room posts a chat message
- **THEN** every participant sees it, the relay sees one envelope of five fields, and the message is encrypted like any other event

#### Scenario: A privileged tool
- **WHEN** a participant without moderation rights starts the timer of a poker room with "Everyone moderates" off
- **THEN** every replica ignores it

#### Scenario: Board content in a room
- **WHEN** a note command is sent to a poker room
- **THEN** every replica ignores it

#### Scenario: Close the room
- **WHEN** the moderator closes a poker room
- **THEN** every later event is ignored by every replica and the room shows that it is closed

#### Scenario: Boards unchanged
- **WHEN** the existing ledger and board tests run
- **THEN** they pass unchanged

#### Scenario: The list
- **WHEN** the shared list is read
- **THEN** it is `chat.post`, `chat.clear`, `timer.start`, `timer.pause`, `timer.reset`, `talk.assign`, `talk.end`, `talk.self`, `talk.done`, `presenter.set`, `settings.update` (for `openFacilitation`, `announceArrivals` and the talk settings) and `board.destroy`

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
