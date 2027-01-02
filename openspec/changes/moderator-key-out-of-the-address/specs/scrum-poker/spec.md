# scrum-poker Specification Delta

## ADDED Requirements

### Requirement: The address of a room gives no role
Once a poker room is open, the address bar and the history of the page SHALL hold the participant link, never the moderator secret. The full link
SHALL be kept sealed with the device key for the tab, and in the library of the browser. Where sealed storage is refused, the address SHALL stay
as it was opened.

#### Scenario: A copied address
- **WHEN** the moderator copies the address of the room and another person opens it
- **THEN** that person gets a seat of their own, without the rights of the moderator

#### Scenario: The moderator reloads
- **WHEN** the moderator reloads the page, or reopens the room from the library of the same browser
- **THEN** they still moderate, in the same seat

#### Scenario: Another device
- **WHEN** the moderator wants to moderate from another device
- **THEN** the share panel gives the moderator link

#### Scenario: No storage
- **WHEN** the browser refuses storage
- **THEN** the address keeps the moderator link and a reload still moderates

#### Scenario: The participant link in the same browser
- **WHEN** the moderator opens the address of the room in another tab of the browser that created it
- **THEN** that tab is a participant, and the library keeps the moderator link
