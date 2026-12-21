## ADDED Requirements

### Requirement: Optional passkey wrap
A vault MAY hold up to 8 additional wraps of its master key, each keyed by the output of the WebAuthn `prf` extension of one passkey through HKDF with a per-wrap random salt and the vault id as associated data. A passkey wrap SHALL never replace the password wrap or the recovery key wrap, and adding or removing one SHALL change only `info.json` and re-encrypt no object.

#### Scenario: Add a passkey
- **WHEN** a person adds a passkey to an unlocked vault
- **THEN** `info.json` gains one entry with a credential id, a salt and a wrapped key, and no other object changes

#### Scenario: Wrong passkey
- **WHEN** a passkey that is not listed in the vault, or a PRF output with another salt, is presented
- **THEN** the unwrap fails and the vault stays locked

#### Scenario: The password stays
- **WHEN** a person tries to remove the password while passkeys exist
- **THEN** it is refused, because the password and the recovery key are always required
