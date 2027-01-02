# sharing Specification Delta

## ADDED Requirements

### Requirement: The address of a board gives no role
Once a board is open, the address bar and the history of the page SHALL hold the participant link, never the facilitator secret. The full link SHALL
be kept sealed with the device key, for the tab and in the library of the browser. Where sealed storage is refused, the address SHALL stay as it
was opened.

#### Scenario: A copied address
- **WHEN** the facilitator copies the address of the board and another person opens it
- **THEN** that person joins as a participant and is offered no facilitator link

#### Scenario: The same browser
- **WHEN** the creator reloads the board, goes back to it, opens its address in another tab or opens it from the library
- **THEN** they still hold the facilitator link

#### Scenario: Another device
- **WHEN** the facilitator wants to facilitate from another device
- **THEN** the share panel gives the facilitator link
