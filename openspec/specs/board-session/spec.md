# board-session Specification

## Purpose
How a board is created, joined and kept alive: the link is the invitation, participants appear in a presence list and a board disappears after inactivity.

## Requirements

### Requirement: Board creation from setup
The system SHALL let anyone create a board without an account by choosing a title, a theme and a retro format, and SHALL open the new board immediately.

#### Scenario: Create a board
- **WHEN** a visitor submits the setup form on /new
- **THEN** a board with the chosen title, theme and columns opens at a unique link

### Requirement: Join by link
The system SHALL let anyone who has the board link join it, and SHALL ask for an optional display name on first join.

#### Scenario: Join with a name
- **WHEN** a person opens a board link for the first time
- **THEN** a name dialog is shown and the person can enter a name or stay anonymous

#### Scenario: Invalid link
- **WHEN** the room id in the link is malformed
- **THEN** an explanation is shown instead of the board

### Requirement: Presence list
The system SHALL show the number and names (or "Anonymous") of the people currently connected.

#### Scenario: Second participant joins
- **WHEN** a second person joins the board
- **THEN** both participants see a count of 2 in the participants menu

### Requirement: Solo mode
The system SHALL offer a solo mode that runs entirely in the browser without contacting the relay.

#### Scenario: Try solo
- **WHEN** a visitor chooses "Try it solo"
- **THEN** a local board opens and no WebSocket connection is made

### Requirement: Board lifetime
The system SHALL keep a board only in participants' replicas and exported board files; the relay SHALL discard its buffer as soon as no participant is connected, and a board SHALL disappear from a device when its local retention period ends.

#### Scenario: Everyone left
- **WHEN** the last participant closes the board
- **THEN** the relay holds no envelope of the room, and only participants' replicas or board files can bring it back

### Requirement: Toolbar slides horizontally on small screens
On narrow screens the toolbar tools SHALL stay on a single row that scrolls horizontally instead of wrapping, so that the columns keep their space.

#### Scenario: Phone
- **WHEN** a participant opens a board at 360 px wide
- **THEN** the toolbar is at most two rows high, the tools row scrolls sideways, and a focused tool is scrolled into view

#### Scenario: Menus
- **WHEN** the participant opens a toolbar menu while the row is scrolled
- **THEN** the menu opens next to its button, not clipped by the row

### Requirement: Simple creation
In simple mode the creation page SHALL show only the title, the retro format and the create button, apply the recommended defaults, and keep every other option available under Advanced.

#### Scenario: Quick start
- **WHEN** a visitor in simple mode picks a format and creates the board
- **THEN** the board opens with the one-hour agenda, everyone facilitating, arrival popups on and the format's voting defaults

#### Scenario: Personalise
- **WHEN** a visitor switches the creation page to Advanced
- **THEN** theme, facilitation, arrival popups, voting columns, passcode, agenda and carry-over actions are shown

### Requirement: Home page resumes work
The home page SHALL show the recent boards as a prominent card above the presentation when the browser has some, with the title, the theme and when it was last opened.

#### Scenario: Returning visitor
- **WHEN** a visitor with two recent boards opens the home page
- **THEN** both boards are listed with their last opened time before the marketing sections

### Requirement: Connection state of participants
The board SHALL show for every connected participant whether they are linked directly, through the relay only or reconnecting, in colour and in words, and SHALL list who left.

#### Scenario: Relay only
- **WHEN** Bob's browser cannot open a direct link and uses the relay
- **THEN** everyone sees an amber dot next to Bob described as "through the relay"

### Requirement: Arrivals and departures
Joins and departures SHALL appear in the activity feed; a board option chosen at creation SHALL decide whether they also appear as short popups.

#### Scenario: Popups off
- **WHEN** the facilitator created the board with arrival popups off and Carol joins
- **THEN** no popup appears and the activity feed says Carol joined

### Requirement: Board options follow the interface mode
The board options dialog SHALL show the essentials in simple mode and every setting in advanced mode, without removing any setting.

#### Scenario: Simple options
- **WHEN** Alice opens the options in simple mode
- **THEN** she sees votes per person and secret voting, and not the talk time budget
- **AND WHEN** she switches to advanced
- **THEN** the talk time budget appears

### Requirement: The local copy survives use
The local encrypted copy of a board SHALL be kept for the chosen retention counted from the last time the board was opened or written, and the start-up cleanup SHALL NOT delete a board that this tab is opening.

#### Scenario: Reopened every day
- **WHEN** Alice opens a board every day and never writes in it, with a retention of 7 days
- **THEN** the board is still on her device after 30 days

### Requirement: The waiting screen asks again
While no connected participant holds the board, the page SHALL offer a "Try again" action and SHALL reconnect by itself at a regular interval.

#### Scenario: A holder arrives
- **WHEN** Bob opens the board while Alice sees the waiting screen
- **THEN** the board appears for Alice without any action, at the latest at the next retry

### Requirement: Primary creation action on the right
The "Create board" button SHALL sit at the right end of the creation form on every layout.

#### Scenario: Desktop
- **WHEN** Alice opens the creation page
- **THEN** the Create board button is in the right half of the form

### Requirement: Join a board from the landing page
The landing page SHALL let a visitor paste a board link and open that board, and SHALL say when the pasted text is not a board link.

#### Scenario: Paste a link
- **WHEN** Bob pastes the link Alice sent him on the landing page and presses Join
- **THEN** the board opens for Bob

#### Scenario: Wrong text
- **WHEN** Bob pastes "hello"
- **THEN** an error says it is not a RetroBoard link and nothing opens

### Requirement: Next retro title suggestion
The creation form SHALL prefill the title with the previous board's title incremented by one when that title ends with a small number, and SHALL keep the dated default otherwise.

#### Scenario: Sprint increment
- **WHEN** Alice opened "Sprint 42" earlier and opens the creation page
- **THEN** the title field shows "Sprint 43"

### Requirement: Voting choices at creation
Advanced creation SHALL let the facilitator choose the votes per person and the sealed ballot, and the new board SHALL start with those settings.

#### Scenario: Five votes, sealed
- **WHEN** Alice creates a board in advanced mode with 5 votes per person and the sealed ballot
- **THEN** the options of the new board show 5 votes per person and the sealed ballot on

### Requirement: New board from the boards menu
The toolbar boards menu SHALL end with an entry that opens the creation page.

#### Scenario: Start another board
- **WHEN** Alice opens the boards menu and chooses "New board"
- **THEN** the creation page opens

### Requirement: A board survives a reload without IndexedDB
When the browser offers no durable local storage, the board SHALL still reopen after a reload, back or forward in the same tab, from an encrypted copy kept for that tab only.

#### Scenario: Private mode reload
- **WHEN** Alice creates a board and adds an idea in a browser without IndexedDB, then reloads the page
- **THEN** the board and the idea are shown, not the waiting screen

### Requirement: Facilitation choice at creation
The board setup SHALL offer "Everyone facilitates" (selected by default) and "One facilitator", and the board options SHALL let a facilitator capability holder switch later.

#### Scenario: Default creation
- **WHEN** a person creates a board without touching the facilitation choice
- **THEN** the board is created with "Everyone facilitates"

#### Scenario: Switch later
- **WHEN** the creator switches an open board to "One facilitator" from the options
- **THEN** the creator becomes the lead facilitator and other participants lose the facilitation controls

### Requirement: One engine for solo and shared boards
Solo boards SHALL run the same event ledger and features as shared boards, with nothing leaving the browser tab.

#### Scenario: Agenda in solo
- **WHEN** Alice tries solo and starts the agenda
- **THEN** the phases, rings and timers behave as on a shared board and no network request carries board data

### Requirement: Feature parity check
A parity test SHALL fail when a board feature is available on shared boards but missing on solo boards.

#### Scenario: New dialog
- **WHEN** a new board dialog is added for shared boards only
- **THEN** the parity test fails until the dialog also works in solo

### Requirement: A solo board follows the rules of a shared board
A solo board SHALL apply exactly the rules, limits and phase behaviour of a shared board; the only differences SHALL be the absence of other participants and of a network, and they SHALL be the declared ones: no invitation link, code or QR until the board is made shareable, no passcode field at creation, no peer-to-peer or relay status, no name nudge.

#### Scenario: Same vote rules
- **WHEN** the same sequence of votes is played on a solo board and on a shared board with one participant
- **THEN** both accept and refuse the same votes with the same reasons

#### Scenario: Parity matrix
- **WHEN** a board feature behaves differently in solo and the difference is not in the declared list
- **THEN** the parity matrix test fails

### Requirement: The relay budgets apply in solo
The in-tab relay of a solo board SHALL refuse frames the real relay would refuse (size, rate) with the same error codes.

#### Scenario: Oversized frame
- **WHEN** a solo board sends a frame larger than the relay's frame limit
- **THEN** the in-tab relay answers with the same error as the real relay and the board shows the same notice

### Requirement: A solo board stays solo until its owner converts it
A board marked solo SHALL stay marked for as long as its local replica exists and SHALL NOT connect to the real relay until its owner chooses "Make this board shareable".

#### Scenario: Many solo boards
- **WHEN** a person has created 60 solo boards and reopens the first one
- **THEN** it is still a solo board and nothing about it is sent to the relay

### Requirement: Making a solo board shareable
The Share action of a solo board SHALL offer "Make this board shareable": it explains that the board stays end-to-end encrypted and cannot go back to solo, and then shows the normal invitation. A passcode cannot be added at that point: it derives the content key, so the events already written would become unreadable.

#### Scenario: Convert
- **WHEN** Alice presses Share on a solo board, accepts
- **THEN** the board connects to the relay, the invitation link and the join code appear, and a second browser opening the link sees the board

#### Scenario: No dead link
- **WHEN** Alice presses Share on a solo board
- **THEN** no invitation link that cannot work is shown

### Requirement: Solo status text
In a solo board the participants panel SHALL say that only the owner is here and SHALL NOT show relay or peer-to-peer status.

#### Scenario: Participants panel
- **WHEN** Alice opens the participants panel of a solo board
- **THEN** it shows her alone and no connection mode

### Requirement: Carry-over from a solo board
Actions SHALL be carried over from a previous solo board by reading its local replica.

#### Scenario: Previous solo retro
- **WHEN** Alice creates a board and picks her previous solo board as the source of open actions
- **THEN** the open actions of that board are listed without any network connection

### Requirement: Team and project come first in creation
The creation page and the board set-up page SHALL show the team and project choice above the format, title and other options, in simple and in advanced mode. Choosing a team SHALL apply the team's defaults to the form below without replacing a title or a format the person has already chosen.

#### Scenario: Order of the page
- **WHEN** a person opens the creation page in either mode
- **THEN** the team and project row appears before the setup form and the agenda editor

#### Scenario: Team defaults reach an untouched form
- **WHEN** a person picks a team that has a default format and a title series before typing anything
- **THEN** the form shows that format and the next title of the series

#### Scenario: Typed choices are kept
- **WHEN** a person has typed a title and then changes the team
- **THEN** the title stays as typed

#### Scenario: Simple mode default
- **WHEN** a person in simple mode never touches the team row
- **THEN** the board belongs to the last team used, with no project, as before

### Requirement: Publish announcement setting
A board SHALL carry a shared setting that turns the publish announcement on or off. It SHALL be off by default, chosen in the creation form (advanced mode) and changeable by facilitators in the board options. A personal preference SHALL let a person start their new boards with it on, and simple mode SHALL apply that preference without showing the toggle.

#### Scenario: Choose at creation
- **WHEN** a facilitator switches "Announce published ideas" on in the creation form
- **THEN** every participant of the board sees the announcement when someone publishes

#### Scenario: Personal default
- **WHEN** a person sets "Announce published ideas on my new boards" in Profile
- **THEN** the creation form starts with the toggle on, and a board created in simple mode has it on

#### Scenario: Older board
- **WHEN** a board created before this setting existed is opened
- **THEN** the setting reads as off and nothing changes for its participants

#### Scenario: Change later
- **WHEN** a facilitator turns the setting on or off in the board options
- **THEN** the change applies to every participant from the next publish

### Requirement: Creation options
The board creation flow SHALL let the facilitator set the title, theme, format, agenda, vote policy, maximum participants, action status mode, carry-over, passcode and talk time, and SHALL offer a one-click quick start using the team defaults.

#### Scenario: Stepper
- **WHEN** a facilitator in advanced mode opens the creation page
- **THEN** the options are grouped in six steps (Team and title, Format and agenda, Voting, Actions, Access, Review), reachable in any order, and the board is created from the Review step; simple mode keeps its one-page form

#### Scenario: Quick start
- **WHEN** a facilitator with a saved team profile clicks "Quick start"
- **THEN** a board is created with the team's defaults and the next sprint title

### Requirement: Smart title
The system SHALL propose the title "<Team> - Sprint <N> - <date>" from the local team profile, incrementing the sprint number from the last retro, and SHALL fall back to "Retro <date>" without a team profile.

#### Scenario: Next sprint
- **WHEN** the last retro of "Team Atlas" was Sprint 42
- **THEN** the proposed title is "Team Atlas - Sprint 43 - <today>"

### Requirement: Participant cap
The system MUST refuse new participants beyond the board's maximum, show them a clear message, and cap the maximum to the facilitator's plan.

#### Scenario: Cap carried by the link
- **WHEN** a facilitator sets a maximum below the plan's cap
- **THEN** the invitation link carries it (`&m=<n>`), the relay refuses the socket that would exceed it, and the genesis stores it so that peers check it again; a value above the plan's cap (15 on the free plan) is lowered to it

#### Scenario: Board full
- **WHEN** a board limited to 10 participants has 10 connected and an 11th opens the link
- **THEN** the 11th sees "This retro is full" and is not connected

### Requirement: One creation flow for a retro and an estimation
The creation page SHALL create both kinds of room. For an estimation it SHALL show the title, the team and project, the deck gallery in place of the format picker and the agenda editor, the theme, the passcode and, in advanced mode, "Everyone moderates" and the voter cap, and SHALL start the room with the same hand-off, passcode vault and library entry as a board. Simple mode SHALL start a room in one press with the team's last theme and a generated passcode.

#### Scenario: Simple
- **WHEN** a person opens `/new?kind=poker` in simple mode and presses "Start the estimation"
- **THEN** a room opens with the team's last theme, the Fibonacci deck and a generated passcode shown in the share dialog, and it is a library entry

#### Scenario: Advanced
- **WHEN** a person opens the same page in advanced mode
- **THEN** the theme picker, the passcode generator, the moderation switch and the voter cap are shown, and the team's project can be set

#### Scenario: The same path
- **WHEN** an estimation is created
- **THEN** its key, room id and moderator secret never leave the tab except in the link, its passcode is stored in the sealed device vault and not in clear storage, and its setup travels in the same hand-off as a board's

#### Scenario: Smart title
- **WHEN** the team's last retro was "Sprint 14"
- **THEN** the estimation's title is proposed as "Sprint 15 estimation" until the person types one

### Requirement: The quick start stays
`/poker` SHALL remain a page that starts an estimation in one press with the team's defaults, and SHALL be the public page of the feature.

#### Scenario: One press
- **WHEN** a visitor presses "Start an estimation" on `/poker`
- **THEN** a room opens with the team's defaults without showing the form, and its options can change the deck and the theme
