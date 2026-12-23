# themes Specification

## Purpose
Visual themes (tokens, note colours, fonts, motion, ambient effects) chosen per board.

## Requirements

### Requirement: Board theme
The system SHALL apply the board's theme to every participant's board view.

#### Scenario: Theme change
- **WHEN** the theme of a board is changed in options
- **THEN** every participant sees the new theme

### Requirement: Readable palettes
The system MUST keep text and note ink contrast at WCAG AA level in every theme.

#### Scenario: Contrast check
- **WHEN** the theme test suite runs
- **THEN** every palette passes the AA contrast ratio

### Requirement: Light and dark variants
Every theme MUST provide a light and a dark variant, and each participant SHALL be able to choose light, dark or system for their own screen without changing the board theme.

#### Scenario: Dark variant on a light theme
- **WHEN** a participant selects "Dark" while the board uses Studio
- **THEN** that participant sees Studio dark and every other participant keeps their own variant choice

### Requirement: Theme set by the facilitator
The system MUST only accept board theme changes made by the facilitator or a co-facilitator.

#### Scenario: Participant tries to change the theme
- **WHEN** a participant without facilitator rights opens board options
- **THEN** the theme picker is read-only and shows who can change it

### Requirement: Product pages use the product design
The landing page, the board creation page and the profile dialog MUST use the product design system and MUST NOT use a board theme.

#### Scenario: Profile after a Halloween board
- **WHEN** a person who just left a Halloween board opens the profile from the landing page
- **THEN** the profile dialog uses the landing design, not Halloween

### Requirement: Variant contrast
Both variants of every theme MUST meet WCAG AA contrast for text, note ink and controls.

#### Scenario: Contrast suite
- **WHEN** the theme test suite runs
- **THEN** every theme variant passes the AA checks

### Requirement: Icon at the left of every labelled button
Every button that shows a text label SHALL show an icon at the left of that label, except numeric or status chips and toggle segments.

#### Scenario: Confirmation dialog
- **WHEN** the facilitator opens the "Empty this column" confirmation
- **THEN** the Cancel button shows an x icon and the confirm button shows an eraser icon, both at the left of their labels

#### Scenario: Guard
- **WHEN** a labelled button without an icon is added to a component
- **THEN** the design guard test fails

### Requirement: Theme animation choice at creation
Theme animation SHALL be on by default and the creation form SHALL offer a toggle to turn it off.

#### Scenario: Turn it off
- **WHEN** the creator switches the animation off
- **THEN** the board shows no ambient animation

### Requirement: Themed rings
Every theme SHALL define the colours of the timer rings for both variants, readable against the board background.

#### Scenario: Halloween board
- **WHEN** a board uses the Halloween theme
- **THEN** the rings use that theme's ring colours and keep a 3:1 contrast with the background

### Requirement: Unread badge is readable
The count on the chat button SHALL reach WCAG AA contrast (4.5:1) against its badge colour in both variants of every theme.

#### Scenario: Dark variant
- **WHEN** a participant has unread chat messages in a dark variant of any theme
- **THEN** the count reaches 4.5:1 on its badge

#### Scenario: New theme
- **WHEN** a theme sets an ink colour that falls below 4.5:1 on its danger colour
- **THEN** the theme test fails

### Requirement: Derived states are readable
Every colour pair the shared stylesheet builds from theme tokens (pressed, selected, placeholder) MUST meet WCAG AA in both variants of every theme.

#### Scenario: Pressed toolbar button
- **WHEN** the theme test suite runs
- **THEN** the label of a pressed toolbar button reaches 4.5:1 on its tinted background in all variants

### Requirement: Genre themes
The system SHALL offer themes evoking popular genres with original names, colours, fonts and effects, each readable in light and dark variants.

#### Scenario: Pirates retro
- **WHEN** a facilitator picks the Buccaneer theme
- **THEN** the board shows its palette, fonts, ambient effect, themed rings and pirate-vocabulary column titles

### Requirement: No third-party intellectual property
Themes MUST NOT include titles, character names, logos, emblems, quotes, music or recognisable designs of existing works, and their fonts MUST be under the SIL Open Font License.

#### Scenario: Review
- **WHEN** a pull request adds a theme
- **THEN** it includes the completed IP checklist and the trademark search notes

### Requirement: Celebration of a finished idea
Each theme SHALL define one celebration, played on a post-it or cluster at the moment the action born from it goes to done, built only from the theme's own tokens, lasting at most 1.5 seconds, never taking focus and never blocking input. The celebration SHALL be derived from the board state, so it plays on every device that sees the change live, and SHALL NOT play for a replayed event, a history load, an undo, or a device that joins and catches up.

#### Scenario: Done on a sticky board
- **WHEN** a participant marks the action of a post-it as done on a board with the sticky theme
- **THEN** that post-it, and the same action in the drawer on every connected device, play the sticky celebration once and then return to their normal look

#### Scenario: Joining late
- **WHEN** a participant opens a board whose ideas are already done
- **THEN** no celebration plays

#### Scenario: Several ideas done at once
- **WHEN** more than three ideas reach done within two seconds
- **THEN** at most three celebrations play one after the other and the rest collapse into one combined burst

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion or the motion setting is reduced
- **THEN** no animation plays and a static check mark shows for 600 milliseconds

#### Scenario: Screen reader
- **WHEN** a celebration plays
- **THEN** the polite live region announces that the idea is done, once

### Requirement: Celebrations use the shared design tokens and the strict CSP
A celebration SHALL use class-based animations or a bounded particle canvas, SHALL load nothing from a third-party origin, and SHALL take its durations, radii and colours from the shared tokens.

#### Scenario: CSP guard
- **WHEN** every celebration plays during the end-to-end guard test
- **THEN** no CSP violation and no console error are reported

### Requirement: Themes are token sets
A theme SHALL only define design tokens; every component SHALL take its look from the tokens and the shared primitives.

#### Scenario: New theme
- **WHEN** a contributor adds a theme file
- **THEN** every screen follows it without component changes

### Requirement: Explicit dropdowns
Every dropdown SHALL show its current value and an open indicator, and SHALL be operable with the keyboard.

#### Scenario: Closed select
- **WHEN** a participant looks at the language select
- **THEN** they see the current language and a chevron

### Requirement: A poker room has a theme chosen by its moderator
A poker room SHALL have a theme that its moderator (the lead facilitator or a co-facilitator) chooses at creation or later, written into the room and applied to every participant, who SHALL choose only the light or dark variant for their own screen. The product pages SHALL keep the product design and SHALL NOT use the room's theme.

#### Scenario: One look for the team
- **WHEN** the moderator of a poker room picks the Noel theme and a participant whose device default is Studio joins
- **THEN** the participant sees the room in Noel, and can switch it only between its light and dark variants

#### Scenario: A participant cannot change it
- **WHEN** a participant without moderation rights opens the room's options
- **THEN** the theme picker is read-only and says that only the moderator can change it, and a theme change they send is ignored by every replica

#### Scenario: Leaving the room
- **WHEN** a person leaves the room for the landing page
- **THEN** the landing page uses the product design and the person's own default theme

#### Scenario: A room made before
- **WHEN** a room with no theme set is opened by two people whose devices use different themes
- **THEN** each sees their own device's theme, and the moderator's options offer to set the room's theme

#### Scenario: An older client
- **WHEN** a client that does not know the theme command is in the room
- **THEN** it keeps and forwards the event, shows its own device's theme and reads the same cards and votes as everybody

### Requirement: Every theme works in the room
In each of the nine themes and in every theme added later, in light and dark, a poker room SHALL meet the contrast and accessibility rules of the themes spec, and the ambient animation, the fonts, the timer rings and the card skins SHALL follow the room's theme under the same reduced-motion rules as a board.

#### Scenario: Contrast over the themes
- **WHEN** the contrast spec runs the room in each theme in light and dark in lobby, voting, waiting and revealed
- **THEN** no text is under 4.5:1 and no card or slot edge is under 3:1

#### Scenario: Ambient animation
- **WHEN** the room's theme has an ambient animation and the person prefers reduced motion
- **THEN** the room shows none

### Requirement: A room theme change applies without reload
A theme chosen by the moderator of a poker room, and a variant chosen by a participant, SHALL apply on every open screen of the room within one second of the event arriving, without a reload and without losing the seat, the own card or the open dialog.

#### Scenario: Moderator changes the theme mid-round
- **WHEN** the moderator picks Noel while two participants have played a card
- **THEN** both participants see the room in Noel within one second, without a reload, and their cards stay sealed and played

#### Scenario: Variant
- **WHEN** a participant switches to dark
- **THEN** their screen turns dark at once and nobody else's changes
