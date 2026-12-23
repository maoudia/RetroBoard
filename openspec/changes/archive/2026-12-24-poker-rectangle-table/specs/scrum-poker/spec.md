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
- **THEN** the seats are 96, 80 and 64 px (before the type scale)

#### Scenario: Twenty voters on a laptop
- **WHEN** 20 voters are seated on a 1280x800 screen
- **THEN** none overlaps another or leaves the stage, and the hand is inside the viewport
