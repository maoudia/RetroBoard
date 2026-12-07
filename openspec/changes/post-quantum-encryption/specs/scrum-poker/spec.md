## ADDED Requirements

### Requirement: Sealed card on a post-quantum room
In a poker room created with a `q` link, each sealed card SHALL be sealed to a hybrid round key (X25519 and ML-KEM-1024) derived for that round, and the reveal SHALL still publish only the private half of that round's key.

#### Scenario: Round key is per round
- **WHEN** a round is revealed
- **THEN** the published key opens the cards of that round and no other, and the cards were never readable before the reveal by anyone who holds only the link
