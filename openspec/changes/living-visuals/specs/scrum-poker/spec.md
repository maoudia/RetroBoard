# scrum-poker Specification Delta

## ADDED Requirements

### Requirement: The table stays in view
The table of a poker room SHALL keep its place between the vote and the reveal on a laptop for up to six seats, and a message of the
application SHALL NOT cover a seat or the table.

#### Scenario: Reveal on a laptop
- **WHEN** the moderator reveals the cards of a team of three
- **THEN** the table is at the same place as before the reveal

#### Scenario: A person joins
- **WHEN** a message says that a person joined
- **THEN** the message covers neither the table nor a seat

#### Scenario: A message closes while a person votes
- **WHEN** a message fades out above the hand and the person taps a card
- **THEN** the card takes the tap, and the message never moves over the hand

### Requirement: The table wears the theme
The table SHALL take its colour from the accent of the theme at a depth on which white words have a contrast of at least 4.5:1, and the value
of a card SHALL never be covered by its corners.

#### Scenario: Card on a phone
- **WHEN** a card is less than 55 px wide
- **THEN** it shows its value without the small corner values

### Requirement: Agreement is a moment
When everyone plays the same card the table SHALL show one short celebration of less than 1.5 seconds, and none with reduced motion.

#### Scenario: Everyone agrees
- **WHEN** the reveal shows a full agreement and the person accepts motion
- **THEN** one sweep of light crosses the table, once

## MODIFIED Requirements

### Requirement: A table on larger screens
On every screen the seats SHALL sit around a rectangular table with rounded corners, the person at the bottom centre and the others in join order, by CSS alone with the DOM kept in join order. From 600 px wide the seats SHALL use the four sides; under 600 px they SHALL use the two long sides of a portrait table and then its top edge. For up to 20 seats none SHALL overlap another or leave the stage, and on a phone the room SHALL still fit one viewport with the hand in the thumb zone.

#### Scenario: Six voters on a tablet
- **WHEN** six voters are seated on a 768x1024 screen
- **THEN** their seats lie on the sides of a rectangular table, the person's seat is at the bottom centre, the round and the primary action are in the middle of the table and no seats overlap

#### Scenario: Six voters on a phone
- **WHEN** six voters are seated on a 390x664 phone
- **THEN** a portrait rectangular table is shown with seats on its left and right sides, the person's seat at the bottom, and the hand is inside the viewport without scrolling the page

#### Scenario: Seat sizes by count
- **WHEN** the room has up to 8, 9 to 14, or 15 to 20 seats
- **THEN** the seats are 96, 80 and 64 px (before the type scale), and 116 px for up to 6 seats from 1024 px wide and 760 px high

#### Scenario: Twenty voters on a laptop
- **WHEN** 20 voters are seated on a 1280x800 screen
- **THEN** none overlaps another or leaves the stage, and the hand is inside the viewport

### Requirement: Cards look like playing cards
Every card of the room SHALL be drawn by one component with a 5:7 ratio: a face with the value large and centred and small corner values (top left, and bottom right turned 180 degrees), and a back with a pattern made only from the theme's tokens and carrying no text. A card SHALL NOT use the pill radius or a hard-coded colour.

#### Scenario: Face and back
- **WHEN** a revealed card and a face-down card are shown
- **THEN** the face shows its value large in the centre and, from 55 px wide, twice small in two corners, the back shows a pattern and no text, and neither has a pill radius

#### Scenario: Themes
- **WHEN** the room is shown in each of the nine themes
- **THEN** each card back has the look of its theme because it uses `--accent` and `--surface`, and no theme file contains card styles
