## ADDED Requirements

### Requirement: Own devices sync when open at the same time
Devices that share a vault key SHALL, while the app is visible and the vault unlocked, meet in a memory-only relay room whose id is derived from the vault key and the UTC day, and SHALL exchange the sealed segments each one lacks, so that no folder, file or cloud account is needed for them to converge. Every frame SHALL be sealed, the relay SHALL store nothing, and the lazy loading of board events SHALL be kept.

#### Scenario: Laptop and phone open together
- **WHEN** a paired laptop and phone are both open and a note is added on the laptop
- **THEN** the phone holds the note's event after the next exchange, with no folder or cloud account

#### Scenario: Unlinkable days
- **WHEN** a relay records the room ids used by the same vault on two different days
- **THEN** the ids differ and nothing recorded links them or reveals a key

#### Scenario: Turned off
- **WHEN** a person turns off "Sync with my other devices when they are open" on a device
- **THEN** that device no longer joins the room and keeps its other sync paths
