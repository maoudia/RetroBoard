# post-quantum-crypto Specification

## Purpose

Hybrid post-quantum cryptography for room and vault encryption: a crypto-agile algorithm registry, hybrid key agreement and signatures, and the supply-chain and review gates around the library, while keeping end-to-end encryption.

## Requirements

### Requirement: Suite registry
The system SHALL define every cryptographic choice as a named, versioned suite in one registry in `packages/crypto`, and every encrypted or signed byte string SHALL name its suite, in the string or in the key that selects its format. Suite `pq1` SHALL use a hybrid KEM of X25519 and ML-KEM-1024, AES-256-GCM, SHA-384 for HKDF and every transcript or key hash, and Argon2id for passwords. A suite id unknown to a build SHALL be refused and SHALL never be replaced by another suite.

#### Scenario: Unknown suite
- **WHEN** a sealed object, a key bundle or a link names a suite this build does not know
- **THEN** it is refused as unreadable with a message that asks for an update, and no weaker suite is tried

#### Scenario: One place
- **WHEN** a reviewer looks for the algorithms the product uses
- **THEN** the registry lists each suite, its primitives, its key and ciphertext sizes and the formats that use it, and no other module chooses an algorithm

### Requirement: Hybrid key establishment
Every step that seals a secret to a public key SHALL use a hybrid KEM that combines X25519 and ML-KEM so that it stays secure if either one holds. A post-quantum KEM SHALL NOT be used alone. The two shared secrets SHALL be combined with HKDF-SHA-384 over a transcript that holds both ciphertexts or ephemeral keys and both public keys, and the result SHALL be an AES-256-GCM key whose additional authenticated data names the suite, the purpose and the context of the caller.

#### Scenario: Either half is enough
- **WHEN** a test replaces the ML-KEM shared secret by random bytes, or the X25519 shared secret by random bytes
- **THEN** the derived key differs from the real one in both cases, and a ciphertext opens only with the real pair

#### Scenario: Not alone
- **WHEN** the code is searched for a call that seals to a public key
- **THEN** every one goes through the hybrid KEM, and an ML-KEM-only or X25519-only function for a new format does not exist

#### Scenario: Wrong context
- **WHEN** a hand-off sealed for one room, purpose or recipient is opened under another
- **THEN** it does not open

### Requirement: Seeds, not stored keys
A device SHALL keep one 32-byte root seed per identity and SHALL derive every private key of every suite from it with HKDF-SHA-384 and a label per algorithm, so that adding an algorithm adds no stored secret and the same seed gives the same keys on any device that holds it.

#### Scenario: Reload keeps the keys
- **WHEN** a participant reloads the tab
- **THEN** the signing key and the hybrid key are the same as before, from the same stored seed, with nothing else stored

#### Scenario: Labels are separate
- **WHEN** the keys derived from one seed are compared
- **THEN** no two algorithms share key material

### Requirement: Versioned formats
Every format that this change touches (link, sealed hand-off, key bundle, sealed ballot, signed event, snapshot, vault object, `info.json`, `.rbv` file, board file, encrypted report) SHALL carry a version, an explicit suite id and a minimum reader version, and SHALL be parsed by a function that refuses a version it does not know rather than guessing. The format of a sealed byte string SHALL be chosen by the key it was sealed to or by the field that holds it, never by sniffing the ciphertext.

#### Scenario: Old file, new build
- **WHEN** a build opens a file or link of an earlier format
- **THEN** it reads it exactly as before and shows what it protects honestly

#### Scenario: New file, old build
- **WHEN** an older build opens a link or file of a newer format
- **THEN** it refuses it as unreadable and never misreads it as an older format

### Requirement: Symmetric strength
A key that a link, a file or a wrap protects the content with SHALL be at least 256 bits for everything created after this change. AES-256-GCM SHALL be the cipher; a random 96-bit nonce SHALL be used only under a key that encrypts fewer than 2^32 messages, and a counter nonce with a random per-object salt otherwise. Keys created before it keep opening what they protect.

#### Scenario: New link
- **WHEN** a board is created after this change
- **THEN** its room key and facilitator secret are 256 random bits

#### Scenario: Old key
- **WHEN** a board whose key is 128 bits is opened
- **THEN** it opens as before and is not described as post-quantum

### Requirement: Downgrade protection
A board, vault or file that declares a suite SHALL be read and written only at that suite or a stronger one. A floor (the weakest suite accepted) SHALL come from the link syntax or the signed genesis, MAY rise through a signed event and SHALL NOT fall. A weaker key, a stripped key bundle or a weaker format SHALL be ignored for that purpose and SHALL NOT make the board fall back.

#### Scenario: Stripped bundle
- **WHEN** an attacker removes the hybrid key from a participant's presence and leaves the X25519 key
- **THEN** no hand-off is sealed to that participant on a post-quantum board and the facilitator sees why

#### Scenario: Old peer on a new board
- **WHEN** a client that only knows the old suite connects to a post-quantum board
- **THEN** it cannot open the link, and it is never sent the board key

#### Scenario: Floor only rises
- **WHEN** an event lowers the floor of a board
- **THEN** every client ignores it

#### Scenario: The person is told
- **WHEN** a hand-off cannot be made because a peer offers only a weaker key
- **THEN** the facilitator is told why and no secret is sent

### Requirement: Algorithm library
The post-quantum algorithms SHALL come from one maintained, MIT-licensed, pure-JavaScript library (`@noble/post-quantum`), pinned to an exact version and loaded lazily so that the entry chunk does not grow. The system SHALL NOT add a WebAssembly module or a CSP relaxation for it. A native WebCrypto implementation MAY replace it behind the known-answer self-test that already selects the curve backend.

#### Scenario: CSP unchanged
- **WHEN** the production build is served
- **THEN** the CSP header is byte-identical to the one before this change

#### Scenario: Old board loads no new code
- **WHEN** a board opened by a link of the old syntax is used for a whole session
- **THEN** the post-quantum chunk is not requested

#### Scenario: Audit status stated
- **WHEN** the security page or the ADR describes the library
- **THEN** it states what independent audit exists for the pinned version and says plainly when there is none

#### Scenario: Gates
- **WHEN** the dependency is added or upgraded
- **THEN** the licence, advisory and size gates pass and the version is exact in the lockfile

### Requirement: Known-answer and property tests
Every primitive and construction SHALL have known-answer tests from published vectors (NIST ACVP or the library vectors for ML-KEM and ML-DSA, the RFCs for the curves), a cross-implementation check of the combiner, round-trip and failure tests, and mutation testing above the baseline in `quality/mutation-baseline.json`. A backend SHALL be used only if it reproduces the known answers.

#### Scenario: Bad backend refused
- **WHEN** a backend returns a wrong known answer
- **THEN** it is not used and the build falls back to another backend, never to a weaker suite

#### Scenario: Every field is covered
- **WHEN** one byte of any field of a sealed hand-off is flipped
- **THEN** opening it returns nothing

### Requirement: No degradation
A change that raises a suite SHALL keep the measured cost of existing use within the thresholds of the no-degradation contract (`quality/pq-benchmark.json` and the budgets of the repository): entry bundle, total bundle, time to open a board, time to join, time to publish and see an event, on a throttled phone profile as well as on desktop. A feature that exists today SHALL still work on a board of the old syntax, and a fallback SHALL NEVER be silently weaker.

#### Scenario: Over a threshold
- **WHEN** a measurement exceeds its threshold
- **THEN** the local gate and CI fail with the number, and the change does not merge until the cost is reduced or the owner accepts a recorded increase

#### Scenario: Silent fallback
- **WHEN** a hybrid operation fails
- **THEN** the person is told the action could not be completed securely and the system does not retry with a classical-only operation

### Requirement: Claims match the shipped crypto
The words "post-quantum" and "post-quantique" SHALL appear in the product, its site, its documentation and its README only where a claims register (`docs/security/post-quantum.md`) maps the sentence to code and a test that exists in the same build. A build in which the post-quantum suite is not shipped SHALL contain none of those words in user-facing text. Copy SHALL say what is protected (confidentiality, then authenticity once signatures are hybrid) and SHALL list what is not yet post-quantum.

#### Scenario: Guard test
- **WHEN** a string with the claim is added before the suite is switched on in the build
- **THEN** a unit test fails

#### Scenario: Honest limits
- **WHEN** a person reads the security page
- **THEN** it says which parts are post-quantum, which are classical, and that the connection to a storage provider is protected by that provider's TLS

### Requirement: Hybrid signatures
Once the signature group ships, signatures on events, snapshots, role changes, the move hand-off and vault identities SHALL be hybrid: Ed25519 and ML-DSA, both required to verify, over the same domain-separated message. ML-DSA-65 SHALL be used for events and ML-DSA-87 for root authority. The `author` field SHALL carry a key id (SHA-384 of the public bundle, truncated to 256 bits).

#### Scenario: One half is not enough
- **WHEN** an event carries a valid Ed25519 signature and an invalid or missing ML-DSA signature on a hybrid board
- **THEN** every client rejects it

#### Scenario: Old board keeps its signatures
- **WHEN** a board created before the signature group is opened
- **THEN** its Ed25519 events verify as before and the board is not described as post-quantum for authenticity

#### Scenario: Verification does not freeze the page
- **WHEN** a joiner folds a log of thousands of hybrid-signed events
- **THEN** verification runs off the main thread and the board stays responsive

### Requirement: Vault and file formats
A vault written after the vault group SHALL declare its suite and format version in `info.json` and in each object header, SHALL bind object headers with SHA-384, SHALL wrap its 256-bit master key with an Argon2id password key and a 256-bit recovery key, and SHALL NOT let any key of the vault travel under a classical-only key agreement (this binds the device pairing design). A vault of the earlier format SHALL open, and SHALL be upgraded only by an action of the person.

#### Scenario: Vault from before
- **WHEN** a `.rbv` file of the earlier format is opened
- **THEN** it opens and the person is offered the upgrade, nothing is rewritten without it

#### Scenario: Pairing
- **WHEN** two devices pair
- **THEN** the vault key reaches the second device sealed under a hybrid key that the pairing authenticated, and a relay that records everything learns nothing a quantum computer can use
