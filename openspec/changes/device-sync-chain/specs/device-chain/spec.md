# Spec Delta

## Purpose

The devices of one person form a chain: they are linked with a QR code, keep the same boards and preferences without an account or a server copy, and the person sees and controls which devices belong to it.

## ADDED Requirements

### Requirement: Two devices link with one code
A person SHALL be able to link two devices by scanning a QR code shown by either of them, with one confirmation on each device, and SHALL NOT be asked for an account, a folder, a password or a recovery key. A short code to type SHALL give the same result. After linking, both devices SHALL hold the union of their libraries, preferences and teams.

#### Scenario: A laptop and a phone
- **WHEN** a person opens the sheet on a laptop that has boards, scans the code with the camera of a phone, presses "Link" on the phone and "Add" on the laptop
- **THEN** the phone lists the boards of the laptop, and nothing was typed

#### Scenario: The phone has the boards
- **WHEN** the boards are on the phone and the code is shown by the new laptop
- **THEN** the result is the same: both devices list the boards

#### Scenario: Both devices have boards
- **WHEN** two devices that each have boards are linked
- **THEN** both list all the boards, and none is replaced or lost

#### Scenario: No camera
- **WHEN** a person types the short code shown by the other device
- **THEN** the two devices link with the same confirmations

### Requirement: Joining needs a press on the device that shows the code
The device that shows the code SHALL add the other one only after the person presses a confirmation that names it, both devices SHALL show the same words to compare, and no board, key or name of a board SHALL be sent before. A code SHALL work for one attempt and two minutes.

#### Scenario: A photographed code
- **WHEN** somebody else scans the code from across the room
- **THEN** the showing device names an unknown device, the person presses "Refuse", and nothing was sent

#### Scenario: An expired code
- **WHEN** a code is used a second time or after two minutes
- **THEN** the device says that the code is no longer valid and how to get a new one

### Requirement: The chain is always encrypted and post-quantum
Linking, exchanging, storing and changing the key of a chain SHALL use the post-quantum hybrid suites of the product, for a scanned and for a typed code. There SHALL be no classical fallback and no setting to turn encryption off.

#### Scenario: Recorded today, attacked later
- **WHEN** somebody records a linking and its exchanges, and later breaks every classical key agreement and signature in it
- **THEN** they recover neither the key of the chain nor any content

#### Scenario: An older device
- **WHEN** a device or a vault that lacks the post-quantum suites is asked to link
- **THEN** it is told to update or upgrade first, and nothing is exchanged

### Requirement: Linked devices keep syncing
Linked devices SHALL exchange what each one lacks whenever at least two of them are open and connected, with no screen to open and nothing to press, and SHALL pass on what they received from other devices. The relay SHALL store nothing and SHALL see only sealed frames in a room whose identifier changes every day.

#### Scenario: A later edit
- **WHEN** a note is added on the laptop a week after linking, while the phone is open on any screen
- **THEN** the phone holds the note within 10 seconds

#### Scenario: Along the chain
- **WHEN** a home computer and an office computer are never open together and a phone meets each of them
- **THEN** the office computer receives the changes of the home computer from the phone

#### Scenario: A device was away
- **WHEN** a device comes back after a month
- **THEN** it receives the changes, a board deleted meanwhile does not come back, and no edit made on either side is lost

#### Scenario: A recording relay
- **WHEN** a relay records every frame for two days
- **THEN** it can read no content, name or key, and nothing it holds links the rooms of the two days

#### Scenario: No chain, no traffic
- **WHEN** a person has no linked device
- **THEN** the application opens no room for the chain

### Requirement: The chain is visible and says what is waiting
The application SHALL show the devices of the chain with a name given automatically that can be changed, mark the current one, and say in words for each one whether it is up to date, when it was last met, and what is waiting for it. It SHALL NOT claim that a device is up to date beyond what it knew at the last meeting.

#### Scenario: Something is waiting
- **WHEN** three changes were made since the phone was last met
- **THEN** the phone reads "3 changes waiting" and the person is told to open RetroBoard on it

#### Scenario: Assistive technology
- **WHEN** a screen reader reads the chain
- **THEN** it is a list of devices, each with its name and its state, and the drawing is hidden from it

#### Scenario: Small screen
- **WHEN** the chain is shown on a phone 360 px wide
- **THEN** the devices are stacked, and nothing scrolls sideways

### Requirement: Sync is offered where it is missed
The sheet to link a device SHALL be reachable in one press from the toolbar of a board and of a poker room, the library, the recent boards of the home page and the profile, always with the same name and the same first screen. An empty library SHALL offer to bring the boards of another device before offering to create one. None of these entries SHALL interrupt a running phase or open by itself.

#### Scenario: A new phone
- **WHEN** a person opens the library on a phone that has no board
- **THEN** the page offers "My boards are on another device" and one press opens the scan, with the short code as the other way

#### Scenario: One name everywhere
- **WHEN** the sheet is opened from the toolbar, the library, the home page or the profile
- **THEN** it has the same title and shows the same first screen

#### Scenario: Already linked
- **WHEN** the device belongs to a chain
- **THEN** every entry opens the chain of devices instead of the offer

### Requirement: A device can be removed or leave
Any device of the chain SHALL be able to remove another one or leave. After a removal the key of the chain SHALL change, the removed device SHALL receive nothing written afterwards, and the other devices SHALL continue with no action. The confirmation SHALL say that the removed device keeps what it already has and that the links of its boards still open them.

#### Scenario: A lost phone
- **WHEN** a person removes a lost phone and then adds a note
- **THEN** the phone never receives the note, even if it is opened and online

#### Scenario: A member that was away
- **WHEN** a laptop was closed during the removal and is opened later with another member
- **THEN** it continues to sync with the new key and nothing is asked

#### Scenario: Leaving
- **WHEN** a person leaves the chain on a device
- **THEN** its key is deleted there, they choose to keep or delete its boards, and the others show it as gone

### Requirement: The limits are said before they hurt
The application SHALL say, where the person links and where something is waiting, that devices sync only while two of them are open, and that with no copy outside the devices the boards are lost with the last device. It SHALL offer a backup file once after the first link, never in a dialog.

#### Scenario: First link
- **WHEN** the first two devices are linked and no folder, account or file holds a copy
- **THEN** one line says it and offers "Save a backup file"

#### Scenario: A copy exists
- **WHEN** a folder or an account is connected
- **THEN** the line is not shown
