## ADDED Requirements

### Requirement: Password managers can save the vault password
Every form that asks for a vault password SHALL carry a username field with `autocomplete="username"` holding the person's vault label, SHALL mark new passwords with `autocomplete="new-password"` and a `passwordrules` attribute matching the password floor, and existing ones with `autocomplete="current-password"`. Board passcode forms SHALL use a username distinct from any vault label.

#### Scenario: Apple Passwords saves a labelled entry
- **WHEN** a person creates a vault password in Safari and accepts to save it
- **THEN** the form exposes the vault label as the username, so the saved entry is named after the vault and not left blank

#### Scenario: Strong password proposed
- **WHEN** the browser offers to generate a password in the new password field
- **THEN** the field's `passwordrules` ask for at least 12 characters

#### Scenario: Passcode and vault are distinct entries
- **WHEN** a person saves a board passcode and the vault password on the same site
- **THEN** the two forms carry different usernames

### Requirement: Unlock with a passkey
When the browser offers WebAuthn with the `prf` extension, Preferences > Sync SHALL let a person with an unlocked vault add a passkey, and the unlock prompt SHALL offer it before the password field. Cancelling or failing the passkey SHALL show the password field without an error tone. The feature SHALL be detected by capability and never by user agent, SHALL contact no server, and SHALL never be the only way to unlock.

#### Scenario: Face ID unlock
- **WHEN** a person who added a passkey opens the app on a locked iPhone vault and confirms with Face ID
- **THEN** the vault unlocks without typing the password

#### Scenario: No PRF support
- **WHEN** the browser or the authenticator returns no PRF output
- **THEN** the option is withdrawn with a plain message and nothing is added to the vault

#### Scenario: Remove a passkey
- **WHEN** a person removes a passkey from the vault
- **THEN** its wrap is removed and the settings explain that the passkey itself is removed in the platform's password settings

### Requirement: A synced passkey unlocks a new device
When the person's password manager syncs a passkey of the vault to another device, that device SHALL be able to unlock the vault with it once `info.json` arrives by any existing path, and SHALL fall back to the password or recovery key when the passkey is absent.

#### Scenario: New phone
- **WHEN** a person imports the vault file on a new iPhone whose iCloud Keychain holds the passkey
- **THEN** the unlock prompt offers the passkey and the library appears after Face ID
