# notifications Specification

## Purpose
Toasts and system notifications: one calm, consistent way to tell a participant what just happened, with actions, stacking and reduced-motion support.

## Requirements

### Requirement: Toasts float in a safe zone
Toasts SHALL be fixed floating cards that never shift the layout and SHALL NOT cover the writing area or the content of the board columns.

#### Scenario: Publishing on a phone
- **WHEN** a participant publishes a note on a phone
- **THEN** the confirmation appears as a floating card under the header, the writing area stays fully visible and usable

### Requirement: Toasts are readable at every size
A toast SHALL wrap its text, stay within the viewport minus gutters and safe areas, show a tone icon, and give its action a target of at least 44 px.

#### Scenario: Narrow screen
- **WHEN** a long message appears at 360 px width
- **THEN** it wraps on several lines and the action stays reachable

### Requirement: Toasts respect time and motion
A toast SHALL show its remaining time, pause while hovered or focused, be dismissible, and drop its animation under reduced motion; warnings SHALL be announced assertively and others politely.

#### Scenario: Reading time
- **WHEN** a person hovers a toast
- **THEN** it stays until the pointer leaves

### Requirement: Voting is optional and its bar is calm
Voting SHALL be switchable on or off for a board at creation and in the options; when off, the voting bar, the vote buttons and the vote and ranking phases SHALL NOT appear. The voting bar SHALL show the voting state as one chip with a word and a colour, and publishing all drafts SHALL live in the toolbar.

#### Scenario: Board without voting
- **WHEN** a board is created with voting off
- **THEN** no voting bar or vote button is shown and the options offer to turn voting on

#### Scenario: State chip
- **WHEN** voting is open and a facilitator taps the chip
- **THEN** voting closes and the chip reads closed

### Requirement: Presentation start is announced
When someone starts the presentation view, every other participant SHALL see a popup naming who started it (or saying it was started when that person is anonymous). Presentation text SHALL stay inside its note and SHALL use the available screen.

#### Scenario: Alice presents
- **WHEN** Alice opens the presentation view
- **THEN** every other participant sees a notification that Alice started presentation mode

### Requirement: The timer panel is a player
The agenda panel SHALL present the rings as a player cover with the play or pause button in the centre, icon-only transport buttons for previous, extend and next, and two same-style buttons to go to the closing phase and to end. The inner ring SHALL show one segment per phase, lit as phases finish. The panel SHALL show everything without a scrollbar when it fits and a visible scrollbar only when it cannot.

#### Scenario: Roomy screen
- **WHEN** a facilitator opens the timer panel on a tall screen
- **THEN** all phases and controls are visible without scrolling

#### Scenario: Steps ring
- **WHEN** two phases are finished
- **THEN** two inner-ring segments are lit

### Requirement: Notification centre
The profile SHALL contain a notification centre with one labelled switch per category and its importance in words, a do-not-disturb control, a sound choice (off by default), a privacy level of the notification text, and per-board overrides (mute this board, change a category for this board).

#### Scenario: Muting one board
- **WHEN** the person mutes a board in the centre
- **THEN** that board raises no attention and the other boards keep their settings

#### Scenario: Importance in words
- **WHEN** the person reads the centre
- **THEN** each switch says whether the category is important or quiet and its default state

### Requirement: Permission in context
The page SHALL ask for the browser notification permission only after the person turns a system category on or accepts an in-page offer shown once on the first hidden-tab event, SHALL call the permission request from a user gesture, and SHALL remember a refusal and explain in the centre how to change it, while the favicon, title and badge keep working.

#### Scenario: Never on load
- **WHEN** a person opens a board for the first time
- **THEN** no permission prompt appears

#### Scenario: Refused
- **WHEN** the person refused the permission
- **THEN** the centre says so with the way to change it, and the favicon dot still works

### Requirement: Notification text protects the board
The text of a system notification SHALL be localised in French or English and SHALL by default contain no idea text, no chat text and no names; the levels names and full SHALL be opt-in per device and SHALL say in words that the text will appear in the operating system's notification centre.

#### Scenario: Default text
- **WHEN** a new idea appears in a person's column with the category turned on
- **THEN** the notification reads "New idea in Start" and does not contain the idea

#### Scenario: Full text opted in
- **WHEN** the person chose the level full
- **THEN** the notification contains the idea text

### Requirement: Grouping and rate limit
A system notification SHALL replace the previous one of the same category (one tag per category) with a count, and the page SHALL show at most one system notification per 5 seconds and six per minute per board, the rest feeding only the favicon and the digest.

#### Scenario: A burst of ideas
- **WHEN** ten ideas arrive in a column within ten seconds
- **THEN** one notification at a time shows "10 new ideas" instead of ten notifications

### Requirement: Notification click goes to the right place
Clicking a system notification SHALL focus the tab and open the panel that matches its category (voting bar, agenda panel, chat, actions) and SHALL mark that category read.

#### Scenario: Chat reply
- **WHEN** the person clicks a "Reply in the chat" notification
- **THEN** the tab is focused, the chat panel is open and the category is marked read

### Requirement: The single time-is-up switch becomes the centre
The former system-notification switch SHALL be replaced by the centre; a person who had it on SHALL keep "timer ending" and "phase changed" on for system notifications without being asked again.

#### Scenario: Migration
- **WHEN** a person who turned the old switch on opens the new version
- **THEN** their timer and phase categories send system notifications and the permission is not requested again

### Requirement: Publish announcement
When the board setting is on, every participant SHALL see one toast per batch of ideas published by the same person into the same column within 3 seconds, naming the author by the display rule of notes, the number of ideas and the column, and never the text of an idea. More than three publishers in that window SHALL give one summary toast. The same batch SHALL be one activity feed entry whether or not the setting is on.

#### Scenario: One person publishes four ideas
- **WHEN** Alex publishes 4 drafts into "Wish List" within 3 seconds and the setting is on
- **THEN** every device shows "Alex published 4 ideas to Wish List" once

#### Scenario: End of the writing phase
- **WHEN** the Write phase ends and 6 people's drafts are published automatically
- **THEN** one summary toast reports 6 people and the total number of ideas, not six toasts

#### Scenario: Anonymous author
- **WHEN** the author shows no name
- **THEN** the line says "Someone" and nothing identifies the author

#### Scenario: Setting off
- **WHEN** the setting is off and someone publishes
- **THEN** no toast shows and the activity feed still lists the batch

#### Scenario: Presenter mode
- **WHEN** the board is in presenter mode
- **THEN** the toast is not shown over the presentation and the feed entry is kept

#### Scenario: Accessibility and motion
- **WHEN** the toast shows
- **THEN** it follows the safe zone, time and reduced-motion rules of toasts and is announced once in the polite live region

### Requirement: Publish announcement is derived
The announcement SHALL be derived from the events each device already receives, SHALL be shown only for live events, and SHALL add no event and no relay traffic.

#### Scenario: Late joiner and replay
- **WHEN** a device joins or replays the log
- **THEN** no toast shows for past publishes

#### Scenario: No extra traffic
- **WHEN** a batch is announced
- **THEN** the relay receives no frame beyond the publish events themselves
