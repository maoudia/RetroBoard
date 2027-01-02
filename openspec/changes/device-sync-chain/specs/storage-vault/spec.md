# Spec Delta

## MODIFIED Requirements

### Requirement: Keys and password
A vault SHALL have a random 256-bit master key. Outside the person's devices it SHALL be stored only wrapped: once by a key derived from the password with a memory-hard function (Argon2id, parameters stored with the wrap, never below the documented floor) and once by a recovery key. A password change SHALL re-wrap the master key only and SHALL NOT re-encrypt any object. A password SHALL have at least 12 characters.

#### Scenario: Password change
- **WHEN** a user changes the password
- **THEN** only `info.json` changes and other unlocked devices keep working

#### Scenario: Recovery key
- **WHEN** a user forgets the password and has the recovery key
- **THEN** they unlock the vault and set a new password

#### Scenario: Key loss
- **WHEN** the password and the recovery key are both lost
- **THEN** the content of the target is unrecoverable, and the application said so when the vault was created

## ADDED Requirements

### Requirement: The key of a vault on linked devices
On a device that belongs to a chain, the master key SHALL be stored only sealed with the key of that device, which cannot be exported, and SHALL need no password.

#### Scenario: A copied browser storage
- **WHEN** the storage of a browser that belongs to a chain is copied to another computer
- **THEN** the copy holds no readable key and no readable board
