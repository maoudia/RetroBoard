## ADDED Requirements

### Requirement: Reminder to update the vault file
When no folder, cloud target or other device has synced the vault in the last 10 minutes and the local copy holds changes the last saved file does not, the shield SHALL show a hint state "Changes not yet in your file", and pressing it SHALL open the share export of the vault file directly. The hint SHALL never be an error and SHALL NOT appear while a phase is running.

#### Scenario: After an edit on an iPhone
- **WHEN** a person with no other carrier edits a board and later presses the shield
- **THEN** the share sheet opens with the vault file, and after saving it the hint clears

#### Scenario: A carrier is live
- **WHEN** a folder or another device synced the vault in the last 10 minutes
- **THEN** no file hint is shown

### Requirement: Open the latest vault file
A device that may be behind SHALL offer "Open your latest vault file" on the board list, and an installed app that supports file handlers SHALL open a `.rbv` file it is launched with. Either way the file SHALL be merged by the normal union, so an older file loses nothing.

#### Scenario: Open from Files
- **WHEN** a person picks the vault file from iCloud Drive with that action
- **THEN** the library gains what the file holds and nothing local is lost

#### Scenario: Double-click on desktop
- **WHEN** an installed desktop app is launched with a `.rbv` file
- **THEN** the file is merged as if it had been imported

### Requirement: Honest iCloud wording
On a device with no folder picker that can share files, the onboarding sheet SHALL present saving the vault file to iCloud Drive or Files as the first path, SHALL say in one sentence that a web app cannot write to iCloud by itself, and SHALL list the other paths this device can do.

#### Scenario: iPhone onboarding
- **WHEN** a person opens the sync sheet on an iPhone
- **THEN** the file path comes first with the iCloud wording and the explanation, and no folder path is shown
