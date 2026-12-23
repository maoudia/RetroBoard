# team-space Specification

## Purpose
Local team workspaces without server storage: boards belong to a team and optionally a project, carry-over of open actions stays within a team, and a team travels by encrypted link or `.retroteam` file without any board content.

## Requirements

### Requirement: Boards belong to a team
Every new board SHALL belong to a local team and MAY belong to one of its projects.

#### Scenario: Creation
- **WHEN** Alice creates a board in simple mode
- **THEN** the last team she used is preselected and she can switch team

### Requirement: Previous actions by team
The carry-over picker SHALL list the open actions of the previous retros of the board's team only, with their source board and date, filterable by project.

#### Scenario: Two teams
- **WHEN** Alice facilitates the Payments and the Search teams and creates a Search retro
- **THEN** the picker shows the open Search actions and none from Payments

### Requirement: Share a team without board content
A team SHALL be shareable through an encrypted link or file that carries its id, name and settings and never board content.

#### Scenario: Teammate joins the team
- **WHEN** Bob opens Alice's Search team link
- **THEN** his Search boards group under the same team on his device

### Requirement: Team and project in simple mode
Simple mode SHALL let a person choose a team (or create one) and give an optional project at creation, in one compact row; advanced mode SHALL show the same row with its longer explanation.

#### Scenario: Choose a project in simple mode
- **WHEN** a person in simple mode picks a team and types a project
- **THEN** the board is assigned to that team and project and the carry-over of the next retro can be filtered by it

#### Scenario: New team in simple mode
- **WHEN** a person in simple mode chooses "New team" and names it
- **THEN** the team is created locally and the board is assigned to it

### Requirement: A team keeps its poker decks
A team in the local team space SHALL be able to hold up to 12 saved poker decks (a name, a look, the cards and a time) and a default deck, which is the id of a saved deck or of a preset. They SHALL be part of the team's record, SHALL stay on this device in the sealed workspace and SHALL travel only through the encrypted vault, merged with the team by its last write.

#### Scenario: Twelve decks
- **WHEN** a team already has 12 saved decks and a person saves another
- **THEN** the person is told the limit and the deck is not saved until one is deleted

#### Scenario: The default
- **WHEN** a team sets a saved deck as its default
- **THEN** that deck is chosen when a poker room is started for that team, and deleting the deck clears the default

#### Scenario: Two devices
- **WHEN** two devices edit the decks of the same team while apart and then sync
- **THEN** the team's record with the later write wins on both, and no deck is duplicated

#### Scenario: Nothing in the clear
- **WHEN** a team with a saved deck is synced to a target
- **THEN** no deck name or card appears in any object of the target

### Requirement: A team remembers its velocity
A team in the local team space SHALL keep a velocity in points per workday and its on/off switch, on at 1 point per workday when never set. It SHALL stay in the sealed workspace, travel only through the encrypted vault, and be the starting value of every poker room started for that team.

#### Scenario: Remembered
- **WHEN** a moderator sets 1.7 points per workday for the team and starts a new room a week later
- **THEN** the new room starts at 1.7 points per workday

#### Scenario: An older team
- **WHEN** a team saved before this change starts a room
- **THEN** the room uses 1 point per workday with the conversion on
