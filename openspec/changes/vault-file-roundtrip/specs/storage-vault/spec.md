## ADDED Requirements

### Requirement: Stable vault file name
The `.rbv` export SHALL always propose the same file name for a vault, derived from its label with the safe-name rules (lowercase ASCII, at most 64 characters), so that saving it again in the same place replaces the previous copy. The device SHALL remember which segments the last saved file held.

#### Scenario: Replace in iCloud Drive
- **WHEN** a person saves the vault file to the same iCloud Drive folder twice
- **THEN** both exports propose the same name, so Files offers to replace the earlier copy

#### Scenario: Safe name
- **WHEN** the vault label contains accents, spaces or a reserved Windows name
- **THEN** the proposed file name is lowercase ASCII, at most 64 characters and not reserved
