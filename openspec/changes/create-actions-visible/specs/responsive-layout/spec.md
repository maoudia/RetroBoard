## ADDED Requirements

### Requirement: The primary action of a creation screen is always in view
On the retro creation page (simple and advanced), the estimation creation page and the poker start page, at 390x844 and 1280x720 and every width between, the primary action (Create, or Next on the advanced steps) SHALL be inside the viewport without scrolling, SHALL NOT be covered by another element, and SHALL be the only primary button of the screen. In the advanced stepper on a phone the steps SHALL fit on one line.

#### Scenario: A long simple form
- **WHEN** the retro creation page is opened at 1280x720 in simple mode
- **THEN** the Create button is visible and clickable before any scroll

#### Scenario: Advanced steps
- **WHEN** the advanced creation page is opened at 390x844
- **THEN** the Next button is visible and clickable, the six steps are on one line, and on the last step Create replaces Next

#### Scenario: Estimation
- **WHEN** the estimation creation page is opened at 1280x720
- **THEN** the Create the room button is visible and clickable before any scroll

### Requirement: The queue never covers the facilitator's actions
On a phone, the estimation queue SHALL be a section of the page under the table, not a modal sheet, so the Open the vote, Reveal and exit buttons stay reachable while it is on screen.

#### Scenario: A vote arrives while the queue is on screen
- **WHEN** the facilitator reads the queue and the first card is played
- **THEN** the Reveal button can be clicked at once
