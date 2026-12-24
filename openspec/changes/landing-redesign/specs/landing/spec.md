## ADDED Requirements

### Requirement: A first screen that shows the product and the privacy claim
The landing page SHALL, on its first screen, say what RetroBoard is (retro boards and scrum poker), show the real board, state that there is no account, that content is end-to-end encrypted and that nothing is stored on a server, and offer one filled call to action that is fully inside the first screen on a phone (390x844), a tablet (768x1024) and a desktop (1440x900).

#### Scenario: The action is in view on every device class
- **WHEN** the landing page is opened on a phone, a tablet and a desktop in French and in English
- **THEN** the filled call to action is visible without scrolling and is at least 44 px high on a phone

#### Scenario: What the server sees
- **WHEN** the visitor presses the "what the server sees" control on the hero board
- **THEN** the notes of the board are shown as ciphertext, the control is marked pressed, and pressing it again restores the notes

#### Scenario: Reduced motion
- **WHEN** the visitor prefers reduced motion
- **THEN** no part of the landing animates, the board is shown in its settled state and the flip between notes and ciphertext is instant

### Requirement: The landing follows the shared tokens in light and dark
The landing page SHALL take its colours, radii and font sizes from the shared tokens, SHALL NOT force a colour scheme, and SHALL show the Studio theme in the visitor's light or dark variant, without a flash on first paint; the marketing pages SHALL NOT be exempt from the design token tests.

#### Scenario: Dark
- **WHEN** a visitor whose device or setting is dark opens the landing page
- **THEN** the page, its sections and the shared controls on it (language, profile, join) are dark with passing contrast, and axe reports no violation

#### Scenario: Seasonal theme
- **WHEN** a seasonal or personal board theme is set
- **THEN** the landing page still shows the Studio theme
