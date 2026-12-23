## ADDED Requirements

### Requirement: Only the recovery wrap uses the unstretched key derivation
A wrap of kind `password` SHALL NOT use `hkdf-sha256`. Wrapping a master key with it SHALL be refused, and a stored password wrap that names it SHALL open to no key.

#### Scenario: Password wrap with hkdf
- **WHEN** a master key is wrapped with kind `password` and `hkdf-sha256`
- **THEN** the call is refused

#### Scenario: Tampered info.json
- **WHEN** a recovery wrap is relabelled as a password wrap in `info.json`
- **THEN** unlocking with a password returns no key
