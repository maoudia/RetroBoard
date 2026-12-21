## ADDED Requirements

### Requirement: No overflow or clipped shadow on phones
At 360, 390 and 412 px wide, the board, the poker room, the start pages and their dialogs SHALL have no horizontal page scroll, no element outside the viewport except inside a scroller, and no shadow or focus ring cut by a parent; an automated test SHALL check it.

#### Scenario: Board on a small phone
- **WHEN** a board with four columns and an open note menu is shown at 360x640
- **THEN** the page does not scroll sideways except inside the columns' scroller, and the menu's shadow is not cut

#### Scenario: Poker room on a phone
- **WHEN** a poker room with eight seats is shown at 390x844
- **THEN** no seat, card or shadow leaves the viewport or is clipped

#### Scenario: A regression
- **WHEN** a change adds an element wider than the screen on a phone
- **THEN** the mobile visual test fails and names the element
