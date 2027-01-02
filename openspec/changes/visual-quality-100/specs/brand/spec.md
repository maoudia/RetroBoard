# brand Specification Delta

## ADDED Requirements

### Requirement: Entry pages are brand pages
The creation page, the start page of Scrum Poker and the library of boards SHALL show the Studio theme and the sky of the brand in the visitor's light or dark variant, whatever theme the season, the team or the last board suggests. Choosing a mood on a creation page SHALL preview it at once, and the board or the room SHALL open in its own theme.

#### Scenario: Creating a retro in December
- **WHEN** a visitor opens the creation page while the season suggests another theme
- **THEN** the page is in Studio, the suggested mood is the one selected, and the board opens in that mood

#### Scenario: Choosing a mood
- **WHEN** the visitor chooses a mood on the creation page
- **THEN** the page takes the look of that mood at once

#### Scenario: First frames
- **WHEN** a visitor opens an entry page on a device in light mode
- **THEN** every frame, from the first one, has the background of Studio: no dark frame and no frame in the theme of the season
