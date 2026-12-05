# grouping Specification

## Purpose
Stacking related notes into groups that can be opened, renamed, ungrouped and dissolved.

## Requirements

### Requirement: Group by dropping
The system SHALL create a group when a note is dropped onto another note of the same column.

#### Scenario: Stack two notes
- **WHEN** a participant drops note B onto note A
- **THEN** a stack of 2 notes is shown in place of A and B

### Requirement: Group panel
The system SHALL open a panel showing the group's notes, an editable title and a dissolve action when a stack is clicked.

#### Scenario: Rename a group
- **WHEN** a participant edits the group title
- **THEN** the new title is shown on the stack for everyone

### Requirement: Automatic dissolution
The system SHALL dissolve a group that has fewer than 2 notes.

#### Scenario: Ungroup one of two
- **WHEN** a note is removed from a group of 2
- **THEN** the group disappears and both notes are loose again

### Requirement: Cluster title
A cluster SHALL have a title that defaults to its shortest idea cut on a word boundary (at most 40 characters), SHALL be renameable by any participant during grouping, and SHALL offer at most three title suggestions derived from its ideas, preferring phrases shared by several ideas over isolated words.

#### Scenario: Default title
- **WHEN** note "Builds take 20 minutes on every push" receives note "Slow CI"
- **THEN** the cluster is titled "Slow CI" until someone renames it

#### Scenario: Shared phrase first
- **WHEN** a cluster holds "Slow pipeline", "The pipeline is slow on Fridays" and "Flaky tests"
- **THEN** the first suggestion is "Slow pipeline"

#### Scenario: Content words only
- **WHEN** a cluster holds "bug in CI" and "CI bug"
- **THEN** only the shortest idea "CI bug" is suggested (words shorter than 4 letters are never suggested alone), and "test" and "tests" count as the same word elsewhere

### Requirement: Cluster as an idea
A cluster SHALL be treated as one idea for voting, ranking and action creation.

#### Scenario: Action from a cluster
- **WHEN** the facilitator creates an action from the top-ranked cluster
- **THEN** the action references the cluster title

### Requirement: Expand all in a column
Each column that has clusters SHALL offer "Expand all" and "Collapse all" when the participant has switched group collapse buttons on (off by default), switching every cluster in that column between a stacked view and an inline expanded view for the current participant; while the all-columns link is on, the choice SHALL apply to every column that has clusters.

#### Scenario: Expand all
- **WHEN** a participant clicks "Expand all" on a column with 3 clusters
- **THEN** the 3 clusters show their ideas inline in that participant's view only

#### Scenario: Off by default
- **WHEN** a participant who never switched group collapse buttons on opens a board with clusters
- **THEN** no collapse button is shown in the column headers and the clusters stay stacked

#### Scenario: Switched on in the profile
- **WHEN** the participant switches group collapse buttons on
- **THEN** the button appears in every column that has clusters

#### Scenario: Spread to all columns
- **WHEN** the link is on and the participant collapses the clusters of one column
- **THEN** the clusters of every column with clusters are collapsed in that participant's view

#### Scenario: One column only
- **WHEN** the link is off and the participant expands the clusters of one column
- **THEN** only that column's clusters expand

### Requirement: Merge clusters
Dropping a cluster onto another cluster of the same column SHALL merge them, keeping the target's title.

#### Scenario: Merge
- **WHEN** a cluster of 2 is dropped on a cluster of 3
- **THEN** one cluster of 5 remains with the target's title

### Requirement: Automatic grouping
A facilitator SHALL be able to group notes by author or by similar ideas after a preview, and undo it.

#### Scenario: By author
- **WHEN** the facilitator applies group by author
- **THEN** each named author has one cluster and anonymous notes stay loose

### Requirement: Move a cluster to another column
A participant SHALL be able to move a whole cluster to another column by drag and drop or from the cluster menu; its ideas, votes and title SHALL move with it.

#### Scenario: Drag a cluster
- **WHEN** Alice drags the cluster "Slow CI" (3 ideas, 2 votes) from "Went wrong" to "To improve"
- **THEN** every participant sees the cluster in "To improve" with its 3 ideas, 2 votes and title

#### Scenario: Keyboard alternative
- **WHEN** a keyboard user opens the cluster menu and chooses "Move to column..." then "To improve"
- **THEN** the cluster moves as with drag and drop and the cluster panel closes

#### Scenario: Locked board
- **WHEN** the board is locked
- **THEN** the move is refused and the cluster stays in place for everyone

### Requirement: Open cluster without sideways scroll
An open cluster SHALL wrap its notes and actions within the panel width and SHALL NOT require horizontal scrolling.

#### Scenario: Narrow column
- **WHEN** a cluster is opened in a narrow column
- **THEN** every note and every action is reachable without sideways scrolling

### Requirement: Contained vote badge and better similarity
The vote pill SHALL stay inside its stack, and similar ideas SHALL be found on normalised words.

#### Scenario: Accents and plurals
- **WHEN** two ideas differ only by accents or plurals
- **THEN** they are suggested as similar

### Requirement: Bulk grouping from the menu
The "Group with" menu SHALL let a user tick several ideas and group them all at once.

#### Scenario: Tick two ideas
- **WHEN** a user ticks two ideas in the menu and confirms
- **THEN** all three ideas are in one cluster

### Requirement: Peek into a cluster
The system SHALL show a cluster's notes on hover (after a short delay) on pointer devices and on tap on touch devices, without changing the board for others.

#### Scenario: Hover
- **WHEN** a participant rests the pointer on a cluster for 300 ms
- **THEN** a preview lists the cluster's notes and disappears when the pointer leaves

#### Scenario: Tap on a phone
- **WHEN** a participant taps a cluster on a phone
- **THEN** the cluster opens and a second tap or a swipe closes it

### Requirement: Cluster motion
Opening and closing a cluster SHALL animate from the stack to the notes and back in under 400 ms, and SHALL not animate when the participant prefers reduced motion.

#### Scenario: Reduced motion
- **WHEN** reduced motion is on and a participant opens a cluster
- **THEN** the notes appear without animation

### Requirement: The Group with list stays inside its menu
The "Group with..." list of the note menu SHALL keep every row and its "Group N" button inside the menu panel at every viewport from 360 px to 2560 px, SHALL wrap long labels without leaving the panel or distorting the row shape, SHALL scroll inside the panel when it holds many ideas, and SHALL keep the button visible and reachable by keyboard.

#### Scenario: Many ideas on a phone
- **WHEN** a participant opens "Group with..." on a 360 px wide screen in a column of 30 ideas
- **THEN** the list scrolls inside the panel, no row crosses the panel edge, there is no horizontal scroll and the "Group N" button stays visible

#### Scenario: A very long label
- **WHEN** an idea of 150 characters without a space is in the list
- **THEN** its row wraps inside the panel and keeps a rounded rectangle shape

#### Scenario: Keyboard
- **WHEN** a participant tabs through the list
- **THEN** every row and the button receive focus in order and none is covered by the panel's fade

### Requirement: One open group per column
Each column SHALL be able to show one open group (cluster) panel at the same time as the other columns, the open group SHALL be personal view state per column, and opening a group SHALL only close the open group of that same column.

#### Scenario: Two columns side by side
- **WHEN** Alice opens the group "Slow CI" in "Went wrong" and then the group "Pairing" in "To improve"
- **THEN** both panels stay open, each inside its own column, and only the second one is focused

#### Scenario: Replace in the same column
- **WHEN** Alice opens another group of "Went wrong" while "Slow CI" is open there
- **THEN** "Slow CI" closes and the other group opens, and the open group of "To improve" is unchanged

#### Scenario: Escape closes one panel
- **WHEN** two panels are open and Alice presses Escape in one of them
- **THEN** only that panel closes and focus returns to its stack

#### Scenario: Group moved or dissolved
- **WHEN** an open group is dissolved, merged into another group or moved to another column
- **THEN** its panel closes; for a merge the target group opens, and for a move the group stays open in its new column

#### Scenario: Phone
- **WHEN** Bob opens a group in one column on a 360 px screen and swipes to another column
- **THEN** the first group is still open when he swipes back, and the column tab shows that a group is open there

#### Scenario: Personal only
- **WHEN** Alice opens groups in two columns
- **THEN** no other participant's view changes and no message is sent to the relay

### Requirement: Group quick-actions menu
A group stack SHALL have a three-dot menu with the same look, position and keyboard behaviour as the note menu, offering colour swatches with more shades, open, rename, create an action, move to column, merge into another group of the column, pin and freeze (facilitators) and dissolve, with the same rights as the group panel.

#### Scenario: Recolour from the stack
- **WHEN** Alice opens the three-dot menu of the group "Deploys" and picks the blue swatch
- **THEN** every non-frozen note of the group turns blue for everyone, without opening the panel

#### Scenario: Participant rights
- **WHEN** Bob, a participant, opens the menu of a group
- **THEN** pin and freeze are not offered, and on a locked board the changing entries are not offered either

#### Scenario: Keyboard
- **WHEN** a keyboard user tabs to the menu button of a group, presses Enter and uses the arrow keys
- **THEN** each entry is reachable, Escape closes the menu and focus returns to the button

#### Scenario: Parity with the panel
- **WHEN** an action is available in the group panel footer
- **THEN** the same action, with the same label, is available in the menu, and the other way round

#### Scenario: Voted group
- **WHEN** Alice chooses Dissolve on a group that has votes
- **THEN** she is asked to confirm before the group is dissolved
