# user-storage Specification

## Purpose
Keeping a person's boards on all their devices with no account and no storage of ours: the sync shield, the onboarding, pairing and the phone behaviour.

## Requirements

### Requirement: Sync shield button
The toolbar SHALL show a sync button at its start, next to the board's encryption badge, to every person whether or not sync is set up. It SHALL use a shield icon whose shape differs for every sync state, SHALL name the state in words in its accessible name and tooltip, and SHALL have a touch target of at least 44 px.

#### Scenario: Not set up
- **WHEN** a person who never set up sync looks at the toolbar
- **THEN** they see the muted shield and pressing it opens the onboarding

#### Scenario: Not the board's encryption badge
- **WHEN** both shields are in the toolbar
- **THEN** they differ in shape and in name, and a screen reader announces them as the board's encryption and the sync state

#### Scenario: Phone
- **WHEN** the toolbar scrolls or hides on a phone
- **THEN** the shield stays among the items that remain reachable

### Requirement: Pressing the shield syncs now
Pressing the shield SHALL sync now when sync is connected and unlocked, SHALL open the unlock prompt when locked, SHALL do the single recovery action when the state has one, and SHALL open the onboarding when sync is not set up. The settings SHALL stay reachable from the confirmation message and from the button's context menu, and the context menu SHALL never be the only path.

#### Scenario: Press to sync
- **WHEN** a person with an unlocked, connected vault presses the shield
- **THEN** a sync starts and a polite message "Synced 12:03" with a link to the settings follows

#### Scenario: Locked
- **WHEN** the vault is locked and the person presses the shield
- **THEN** the unlock prompt opens

### Requirement: Sync works in any folder
The folder path SHALL make no assumption about which service carries the folder: it SHALL write only its own `RetroBoard` folder inside the folder the person picks, SHALL show no provider-specific text, and SHALL leave carrying the folder to the person. A directory the browser refuses SHALL be explained with a suggested subfolder.

#### Scenario: A refused directory
- **WHEN** the picker refuses the folder the person chose
- **THEN** a message explains that the browser does not allow it and proposes making a subfolder

#### Scenario: Any carrier
- **WHEN** the chosen folder is carried by any file sync client or by none
- **THEN** the app behaves the same and names no provider

### Requirement: The vault can move
A person SHALL be able to choose another folder later, and the vault SHALL be identified by its vault id so that the same vault continues from the new place. Two different vaults SHALL never be merged silently.

#### Scenario: Move the vault
- **WHEN** a person moves the vault folder with their own tools and chooses it again
- **THEN** sync continues with the same vault and nothing is duplicated

#### Scenario: A folder with another vault
- **WHEN** the person picks a folder that holds a different vault
- **THEN** they are asked to use that vault or to create a new one there, and nothing is merged

### Requirement: Onboarding without an account
A sheet SHALL explain in plain words, before any choice, that sync needs no account, that the copy is encrypted and that the person chooses where it lives. It SHALL then offer only the ways this device can really do, detected by feature and never by user agent, with the best one first, and a short answer to why there is no cloud account.

#### Scenario: A phone
- **WHEN** a person opens the sheet on a browser with no folder picker
- **THEN** the folder path is not shown and the ways that work on a phone are

#### Scenario: Desktop Chromium
- **WHEN** a person opens the sheet on desktop Chromium
- **THEN** "A folder on this computer" comes first

### Requirement: A quiet nudge
A single dismissible, once-only nudge SHALL appear after the person's first board is created. It SHALL NOT appear as a dialog or during a running phase.

#### Scenario: The nudge
- **WHEN** a person creates their first board
- **THEN** a dismissible line offers to keep boards on other devices, and once dismissed it does not return on that device

#### Scenario: Never during a retro
- **WHEN** a phase is running
- **THEN** the nudge is not shown

### Requirement: Pairing without a platform
Two devices SHALL be able to pair through a short secret shown as a QR code and as words, using a password-authenticated key exchange so that neither the relay nor an observer can learn the key or guess the secret offline. The secret SHALL expire after two minutes and allow one attempt.

#### Scenario: Pair two devices
- **WHEN** the second device scans the QR code or types the words within two minutes
- **THEN** it receives the vault key and the library appears after the segments arrive

#### Scenario: Wrong or late secret
- **WHEN** a wrong secret is entered, or the secret is used after two minutes
- **THEN** pairing fails, nothing is revealed and a new secret is needed

### Requirement: Pairing moves keys, not credentials
The exchange SHALL move the vault key and a target description and SHALL NOT move provider credentials. Devices MAY exchange the missing sealed segments directly while both are open on the pairing screen. The relay SHALL remain memory-only and see only ciphertext, sizes and timing.

#### Scenario: No credentials move
- **WHEN** the first device is connected to a cloud provider
- **THEN** the second device is told which provider and signs in itself, and no token is transferred

#### Scenario: A recording relay
- **WHEN** a relay records every frame of a pairing
- **THEN** nothing it recorded lets it learn the vault key

### Requirement: Phone behaviour
Sync on a phone SHALL work only while the app is open, and SHALL say so. The sign-in state of a provider SHALL survive leaving and returning to the app. "Stay unlocked on this device" SHALL be an explicit opt-in that can be turned off.

#### Scenario: Return from the sign-in page
- **WHEN** a person is sent to sign in and returns to the installed app
- **THEN** the sign-in completes, or a clear message explains that the state was lost and how to retry

#### Scenario: Stay unlocked
- **WHEN** a person turns on "Stay unlocked on this device" and reloads
- **THEN** the vault stays unlocked until they turn it off

### Requirement: Opt-in encrypted persistence
When the user connects a storage target, the application SHALL write their boards, board library and preferences to it only as encrypted objects, and SHALL NOT send them to any server of ours or to any other third party. Without a connected target the application SHALL behave as before, keeping data in the browser.

#### Scenario: Nothing leaves without consent
- **WHEN** a user has never connected a target
- **THEN** the application makes no request to any storage provider and loads no provider script

#### Scenario: Only ciphertext is written
- **WHEN** a user edits a board while a target is connected
- **THEN** every file written to the target is an encrypted object whose name reveals neither the board id nor its title

### Requirement: Preferences > Sync
The preferences SHALL have a Sync section where the user chooses a folder with the directory picker and the application then syncs boards, preferences and the rest of the user's own data there automatically, as encrypted files, with debounced writes and a pull on open, on focus, on a timer and on demand. Whatever sync client the user runs on the folder carries the files onward, and the application SHALL NOT need a sign-in, an account of ours or any third-party origin for it.

#### Scenario: Pick a folder
- **WHEN** a user chooses a folder in Preferences > Sync and creates a vault password
- **THEN** encrypted files appear in a `RetroBoard` subfolder of it and later edits of boards and preferences are written there without a further action

#### Scenario: Browser without the folder API
- **WHEN** the browser has no directory picker (Safari, Firefox, iOS and Android browsers)
- **THEN** the Sync section says that folders need a desktop Chromium browser and that other ways are coming, and the application keeps its data in the browser as before

### Requirement: Password and recovery key before the first sync
Sync SHALL NOT start until the user has set a vault password and has been shown a recovery key, and has acknowledged that if both are lost the synced data is unreadable and cannot be recovered by anyone. There SHALL be no way to sync without a password and no setting that turns encryption off.

#### Scenario: Acknowledgement
- **WHEN** a user creates a vault
- **THEN** the first sync starts only after they tick that they stored the recovery key and that they understand a lost password and recovery key mean unreadable data

#### Scenario: No switch
- **WHEN** a user looks through the sync settings
- **THEN** there is no option to sync without encryption or without a password

### Requirement: Sign in without registering
For a cloud provider that needs a sign-in (OneDrive from its group), a user SHALL connect by signing in with their own account and SHALL NOT have to register an application, create a key or paste a secret. The application registration SHALL be a one-time step of the maintainer, and its public client id SHALL be configuration of the site.

#### Scenario: Sign in with Microsoft
- **WHEN** a user presses "Sign in with Microsoft" and signs in with an Outlook, Hotmail or Live account
- **THEN** the application syncs files in its own OneDrive app folder and asks nothing else of the user except the vault password

#### Scenario: Provider not configured
- **WHEN** the site has no client id for a provider (for example a self-hosted copy)
- **THEN** the application does not offer that provider

### Requirement: Board library
The application SHALL keep an encrypted library of the boards the user created and the boards they chose to save after joining by link. An entry SHALL hold the board id, title, team reference, role, origin, last activity, a sealed key reference to reopen the board, and its archived state. The library SHALL exist before any target is connected, in the browser, and SHALL be kept in the target once one is connected.

#### Scenario: Created boards are listed
- **WHEN** a user creates a board
- **THEN** it appears in their library with its title and last activity

#### Scenario: Joined boards are opt-in
- **WHEN** a user joins a board by link and has not saved it
- **THEN** the board is not in the library, and a "Save to my library" action adds it

#### Scenario: Open, archive, forget
- **WHEN** a user opens, archives or forgets a library entry
- **THEN** opening reopens the board with its keys, archiving hides it from the main list and keeps its data, and forgetting removes the entry and, after confirmation, its mirrored events from the target and this browser, without affecting other participants

#### Scenario: Passcode boards
- **WHEN** a library board has a passcode
- **THEN** the passcode is not stored and the user is asked for it when reopening

### Requirement: Change of device
A user with a new device SHALL see their library after choosing the same target and entering the vault password, the recovery key, or scanning a pairing code, and SHALL be able to open any listed board, with its events fetched when it is opened.

#### Scenario: New device
- **WHEN** a user chooses the same folder (carried there by their sync client) on a second computer and enters the password
- **THEN** the library and the preferences appear within one sync and no board events are downloaded until a board is opened

#### Scenario: Board history restored
- **WHEN** the user opens a library board on the new device
- **THEN** its events are restored from the target and the board continues on the normal live path

#### Scenario: Merge with local boards
- **WHEN** the new device already has local boards and preferences
- **THEN** the libraries are united and each preference takes its newest value

### Requirement: Status and control
The application SHALL show the state of the connection (synced with time, syncing, offline, locked, allow folder access, folder not found, waiting for a file from the sync client, sign in again, target full, needs attention with a reason), SHALL offer "Sync now", and SHALL keep working on the local copy whatever the state.

#### Scenario: Folder access to grant again
- **WHEN** the browser asks again for permission on the folder
- **THEN** the status says "Allow folder access" with a button, local editing continues, and one click restores sync

#### Scenario: Accessible status
- **WHEN** the status changes
- **THEN** it is announced politely to assistive technology and the dialog has no axe violation

### Requirement: Disconnect and forget
The user SHALL be able to disconnect the storage, which stops sync and removes the tokens, credentials, directory handle, vault key and cached target settings from the browser. The user SHALL be able to also delete their vault from the target, after entering the password.

#### Scenario: Disconnect
- **WHEN** a user disconnects
- **THEN** the application stops writing, keeps no access to the target and keeps the local boards

#### Scenario: Revocation is explained
- **WHEN** a provider offers no revocation call for the application
- **THEN** the dialog links to the provider's page where the user removes the application's access, and says what stays valid until then
