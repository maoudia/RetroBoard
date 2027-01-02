# Spec Delta

## MODIFIED Requirements

### Requirement: Onboarding without an account
The sheet SHALL open on linking a device, with a QR code already shown, and say in one or two plain sentences that no account is needed and that everything is encrypted. The other ways (a folder, an account, a server, a file) SHALL be folded under one control, offering only what this device can really do, detected by feature and never by user agent, with a short answer to why there is no cloud account.

#### Scenario: A phone
- **WHEN** a person opens the sheet on a browser with no folder picker
- **THEN** linking a device comes first and the folder is not among the other ways

#### Scenario: Desktop Chromium
- **WHEN** a person opens the sheet on desktop Chromium
- **THEN** the QR code is shown with no press, and "A folder on this computer" is the first of the other ways

### Requirement: Pairing without a platform
Two devices SHALL be able to pair through a short secret shown as a QR code and as words, using a password-authenticated key exchange so that neither the relay nor an observer can learn the key or guess the secret offline. Either device SHALL be able to show the secret, whichever has boards, and no folder or account SHALL be needed first. The secret SHALL expire after two minutes and allow one attempt.

#### Scenario: Pair two devices
- **WHEN** the second device scans the QR code or types the words within two minutes, and both confirm
- **THEN** both devices hold the key and the library appears after the segments arrive

#### Scenario: Wrong or late secret
- **WHEN** a wrong secret is entered, or the secret is used after two minutes
- **THEN** pairing fails, nothing is revealed and a new secret is needed

### Requirement: Pairing moves keys, not credentials
The exchange SHALL move the vault key and, when the vault is also kept in a place, a description of it, and SHALL NOT move provider credentials. Paired devices SHALL continue to exchange the missing sealed segments whenever both are open. The relay SHALL remain memory-only and see only ciphertext, sizes and timing.

#### Scenario: No credentials move
- **WHEN** the first device is connected to a cloud provider
- **THEN** the second device is told which provider, may sign in itself, syncs with the first device meanwhile, and no token is transferred

#### Scenario: A recording relay
- **WHEN** a relay records every frame of a pairing
- **THEN** nothing it recorded lets it learn the vault key

### Requirement: Password and recovery key before the first sync
No copy SHALL leave the person's own devices, to a folder, an account, a server or a file, until the person has set a vault password, has been shown a recovery key, and has acknowledged that if both are lost that copy is unreadable and cannot be recovered by anyone. Linking devices SHALL NOT ask for a password. There SHALL be no setting that turns encryption off, for linked devices as for any other copy.

#### Scenario: Acknowledgement
- **WHEN** a person connects a folder, an account or a server, or saves a vault file for the first time
- **THEN** the first write starts only after they tick that they stored the recovery key and that they understand a lost password and recovery key mean unreadable data

#### Scenario: Linked devices only
- **WHEN** a person links two devices and uses no other way
- **THEN** no password is asked, and everything exchanged and kept is encrypted

#### Scenario: No switch
- **WHEN** a user looks through the sync settings
- **THEN** there is no option to sync without encryption
