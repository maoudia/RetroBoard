## ADDED Requirements

### Requirement: A demo example in solo mode
"Try it solo" SHALL offer a "Show an example" switch, off by default and remembered on the device. When it is on, the solo board SHALL open filled with a translated example retro (columns, ideas by fictitious people, groups, votes, actions and an agenda phase) built locally with the ordinary commands, marked "Demo", with a "Start empty" action, and without any network request carrying board data.

#### Scenario: Demo on
- **WHEN** a visitor turns on "Show an example" and chooses "Try it solo" in English
- **THEN** a solo board opens with English ideas, two groups, votes and two actions, a "Demo" mark is shown and no WebSocket connection is made

#### Scenario: Demo off
- **WHEN** the switch is off
- **THEN** "Try it solo" opens an empty solo board as before

#### Scenario: Start empty
- **WHEN** the visitor chooses "Start empty" on the demo board
- **THEN** a new empty solo board opens
