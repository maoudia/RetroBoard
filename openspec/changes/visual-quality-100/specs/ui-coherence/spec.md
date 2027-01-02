# ui-coherence Specification Delta

## ADDED Requirements

### Requirement: Every icon is drawn
An icon named anywhere in the source of the application SHALL be part of the bundle, so that no control shows an empty place instead of its icon.

#### Scenario: Presentation mode
- **WHEN** a facilitator opens a board on a desktop
- **THEN** the button "Present" shows its icon

### Requirement: Folded sections show that they open
A section that folds SHALL show a marker before its title that turns when the section opens, in every dialog and page.

#### Scenario: QR code in the invitation
- **WHEN** a person opens the invitation and the QR code is folded
- **THEN** a marker before "QR code" shows that the section opens

### Requirement: Small buttons stay easy to press
The small size of a button SHALL be at least 32 px high.

#### Scenario: Library row
- **WHEN** a person opens the library on a laptop
- **THEN** "Open", "Archive" and "Forget" are at least 32 px high

### Requirement: Pages scroll to their end
Every page that is not a board or a room SHALL scroll to its last element at any window height.

#### Scenario: Long library on a phone
- **WHEN** the library holds more boards than the screen can show
- **THEN** the visitor scrolls to the last board and to the legal links

### Requirement: What floats blurs what is under it
A bar or a panel that floats over the page SHALL blur the content under it in every engine, so that text that scrolls under a bar is never read through it. A visitor who asks for less transparency SHALL get a plain surface on the pages of the brand.

#### Scenario: Steps of the creation page
- **WHEN** a visitor scrolls the creation page and a label passes under the bar of the steps
- **THEN** the label is blurred and the words of the bar stay readable

### Requirement: "Read more" only when a line is hidden
A note SHALL step its text down and offer "read more" only when at least one line of its text is hidden, whatever the font and the engine.

#### Scenario: One-line note in Firefox
- **WHEN** a note of one line is shown at the dense level in Firefox
- **THEN** the text keeps its size and the note shows no "read more"
