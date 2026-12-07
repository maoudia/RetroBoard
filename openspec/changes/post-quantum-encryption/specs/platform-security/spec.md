## ADDED Requirements

### Requirement: Proof of the transport key exchange
The system SHALL prove, in the production smoke test and in a browser test where the browser reports it, which key-exchange group the connection negotiated, and SHALL document for self-hosters which TLS stacks give a hybrid exchange (X25519MLKEM768) in front of the container image. The documentation SHALL state that the exchange is negotiated by the browser and the edge, and that board confidentiality does not depend on it.

#### Scenario: Hybrid group seen
- **WHEN** the smoke test connects to production with a Chromium that offers X25519MLKEM768
- **THEN** it records the negotiated group and fails the check only if the group is a classical one while the edge is documented to support the hybrid

#### Scenario: Self-hosting
- **WHEN** an operator reads the self-hosting guide
- **THEN** it names the TLS versions that negotiate the hybrid group and says the board stays encrypted end to end when they do not

#### Scenario: Documentation is honest
- **WHEN** a person reads the security page or the self-hosting guide
- **THEN** both say the transport is defence in depth and the board stays encrypted end to end without it

### Requirement: Supply chain of the cryptographic library
The cryptographic dependency SHALL be pinned to an exact version, SHALL pass the licence and advisory gates, SHALL have its published tarball checked against its repository tag at upgrade, and every upgrade SHALL re-run the known-answer tests, the benchmark and the bundle budget.

#### Scenario: Upgrade
- **WHEN** a pull request changes the version of `@noble/post-quantum`
- **THEN** CI runs the known-answer tests, the benchmark and the budget, and the pull request names the changelog entries that touch the algorithms

### Requirement: Security page and claims register
The site SHALL publish a security page, in French and English, that states the threat (recording now, opening later), what is protected by which algorithm, what is classical today, the status of the library's audit, and how to report a problem, and the repository SHALL keep the claims register that backs every post-quantum sentence in the product.

#### Scenario: Reader checks a claim
- **WHEN** a person follows a post-quantum claim to the register
- **THEN** it names the code, the test and the format version that make the sentence true
