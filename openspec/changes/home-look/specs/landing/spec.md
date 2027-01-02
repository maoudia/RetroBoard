# landing Specification Delta

## ADDED Requirements

### Requirement: The look of the home page has knobs
The home page SHALL offer three materials (glass, soft, matte) and three knobs, hour, colour and depth, usable by pointer, by keyboard and by assistive technology. The look SHALL stay on the
device, SHALL apply to the pages of the brand only, and one press SHALL bring the original back.

#### Scenario: Night
- **WHEN** a visitor turns the hour past 19:00
- **THEN** the page turns dark

#### Scenario: A board keeps its theme
- **WHEN** a visitor who changed the look opens a board
- **THEN** the board shows the theme of its facilitator

#### Scenario: Readable in every colour
- **WHEN** the colour is turned to any position
- **THEN** the words on the main button keep a contrast of 4.5:1

### Requirement: A language has its flag and its name
The choice of the language SHALL show a flag for each one. The flag SHALL be hidden from assistive technology, and the name or the code of the
language SHALL always be there for it.

#### Scenario: Screen reader
- **WHEN** a screen reader reads the choice in the bar, where only flags are seen
- **THEN** it says "FR" and "EN" and which one is on

### Requirement: Every material is readable
In each material, light and dark, every control of the pages of the brand SHALL keep a visible edge or a visible fill, and every text a contrast of
4.5:1.

#### Scenario: Matte at night
- **WHEN** a visitor chooses matte and turns the hour past 19:00
- **THEN** the page has no accessibility violation

### Requirement: Matte is the first material
A page of the brand SHALL be matte for a visitor who chose no material, from its prerendered HTML on. A stored material SHALL win, and
"Original" SHALL give matte back. A board SHALL carry no material.

#### Scenario: First visit
- **WHEN** a visitor who stored nothing opens a page of the brand, scripts run or not
- **THEN** the page is matte

#### Scenario: Glass chosen
- **WHEN** a visitor who chose glass opens a page of the brand again
- **THEN** the page is glass

#### Scenario: Original
- **WHEN** a visitor who chose another material presses "Original"
- **THEN** the page is matte
