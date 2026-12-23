# scrum-poker Specification

## Purpose
Scrum poker room layout and design: one-viewport phone room, voter bar, card dock and reveal states across desktop and phone.

## Requirements

### Requirement: One viewport on a phone
On a phone (under 600 px wide) the room SHALL be a bar, a middle region and a dock over the dynamic viewport, and the page SHALL NOT scroll. For up to 8 voters, in every state (lobby, voting, waiting, revealed, between rounds), the room SHALL fit 390x664 and 360x640 without the middle region scrolling; for 9 to 20 voters only the middle region SHALL scroll.

#### Scenario: Eight voters, every state
- **WHEN** a room of 8 voters with 24-character names is open on a 390x664 phone, before voting, with some voted and after the reveal
- **THEN** the document does not scroll, the middle region's scroll height is not above its client height, and the bar, every seat and the dock are inside the viewport

#### Scenario: A small phone in French
- **WHEN** the same room is open on a 360x640 phone in French
- **THEN** the page does not scroll and the dock is inside the viewport

#### Scenario: Twenty voters
- **WHEN** 20 voters are seated on a 390x664 phone
- **THEN** the middle region scrolls on its own and the bar and the dock do not move

### Requirement: The hand lives in the thumb zone
While a round is open a voter's hand SHALL be in the dock at the bottom of the screen, above the safe-area inset on a phone, inside the viewport and in the same place in every state where it shows. Every card SHALL be at least 44x44 px and at least 6 px from the next, and the hand SHALL NOT overflow the page sideways.

#### Scenario: Open round on a phone
- **WHEN** a voter on a 390x664 phone looks at an open round with a 13-card deck
- **THEN** every card is visible at once in two rows at the bottom of the screen, each at least 44x44 px

#### Scenario: Nothing hidden behind the hand
- **WHEN** the hand is shown on a phone
- **THEN** it does not overlap any seat or text of the middle region

#### Scenario: Same place in every state
- **WHEN** a voter goes from not voted to voted, and to a new round
- **THEN** the hand's box does not move

### Requirement: A deck wraps or scrolls
A deck of up to 14 cards SHALL wrap in centred rows. A custom deck of 15 to 24 cards SHALL be one row that scrolls sideways with snapping, with the chosen card scrolled into view.

#### Scenario: Thirteen cards
- **WHEN** the deck is Fibonacci with the coffee card on a 390 px phone
- **THEN** the cards wrap in rows of 7 and 6, centred

#### Scenario: Twenty cards
- **WHEN** a room has a custom deck of 20 cards on a phone
- **THEN** the hand is one row that snaps to cards, and every card is reachable by touch, by the arrow keys and by typing its name

### Requirement: The dock holds only what can be tapped
The dock SHALL hold what this person can act on in this state and nothing else: the hand and, for the moderator, Reveal once a card is in; after the reveal, Vote again and Next round for the moderator and at most one line of text for a voter. An observer SHALL have no dock. After the reveal the hand SHALL leave the dock instead of fading.

#### Scenario: After the reveal, a moderator
- **WHEN** the round is revealed and the person is the moderator
- **THEN** the dock shows Vote again and Next round and no hand, and both buttons are inside the viewport

#### Scenario: After the reveal, a voter
- **WHEN** the round is revealed and the person is not the moderator
- **THEN** the dock shows one hint line and no control, and the person's own card is face up on their seat

#### Scenario: An observer
- **WHEN** a person joins a full room as an observer
- **THEN** there is no hand and no dock, and the status line says they are watching

### Requirement: Cards look like playing cards
Every card of the room SHALL be drawn by one component with a 5:7 ratio: a face with the value large and centred and small corner values (top left, and bottom right turned 180 degrees), and a back with a pattern made only from the theme's tokens and carrying no text. A card SHALL NOT use the pill radius or a hard-coded colour.

#### Scenario: Face and back
- **WHEN** a revealed card and a face-down card are shown
- **THEN** the face shows its value large in the centre and twice small in two corners, the back shows a pattern and no text, and neither has a pill radius

#### Scenario: Themes
- **WHEN** the room is shown in each of the nine themes
- **THEN** each card back has the look of its theme because it uses `--accent` and `--surface`, and no theme file contains card styles

### Requirement: The chosen card and the empty slot are shapes
The chosen card of a hand SHALL be shown by shape (lifted, ringed, with a check badge) and not by colour alone, SHALL keep the contrast of the face and SHALL NOT be dimmed. An empty slot SHALL be a dashed edge with a clock icon and an edge of at least 3:1 contrast.

#### Scenario: Chosen card, no colour
- **WHEN** a voter picks the 8 and the page is rendered in greyscale
- **THEN** the 8 is still the only card that is lifted, ringed and checked, and its value reads at 4.5:1 or better

#### Scenario: Picking is quick
- **WHEN** a voter picks a card
- **THEN** the lift animates for at most 150 ms, and not at all under reduced motion

#### Scenario: Waiting seat
- **WHEN** a voter has not chosen
- **THEN** their seat shows a dashed empty slot with a clock icon whose edge has at least 3:1 contrast against its surface in every theme

### Requirement: The reveal flips the cards quickly, or not at all
On the reveal every seat's card SHALL turn from back to face in 280 ms, all starting within 60 ms of each other, so that none is turning 400 ms after the reveal. Under reduced motion, from the system preference or the application setting, there SHALL be no animation. The value of a card SHALL NOT be in the page before the reveal.

#### Scenario: Timing
- **WHEN** a moderator reveals a round of 8 cards
- **THEN** every flip lasts 280 ms, the last starts no later than 60 ms after the first, and none is running after 400 ms

#### Scenario: Reduced motion
- **WHEN** the person prefers reduced motion and the round is revealed
- **THEN** the page has no running animation and the faces are visible at once

#### Scenario: Nothing early
- **WHEN** a round is open and three of four voters have chosen
- **THEN** no element of the page contains any voter's card value, in the document or in an attribute

### Requirement: Seats show state without showing cards
Each seat SHALL show an avatar, the name on one line with an ellipsis, a card slot, the role as an icon with an accessible name and the state as an icon with an accessible name (Voted, Waiting, Watching). Before the reveal a voted seat SHALL show a card back and a waiting seat an empty slot; after it, the face once. A seat SHALL NOT show a value twice.

#### Scenario: Voted and waiting
- **WHEN** two of three voters have chosen
- **THEN** two seats show a card back with a check and one shows an empty slot with a clock, and a screen reader announces each as the name followed by "voted" or "waiting"

#### Scenario: A long name
- **WHEN** a person is called "Maximilienne-Alexandra Durand"
- **THEN** the seat shows one line with an ellipsis, its height equals the other seats' and the full name is its accessible name

#### Scenario: After the reveal
- **WHEN** the round is revealed
- **THEN** each seat shows its card face once and no caption repeats the value

#### Scenario: The person's own seat
- **WHEN** the room is shown to a person
- **THEN** their avatar has a ring and a hidden word "you", and a moderator's seat has a crown icon named "Moderator"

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

### Requirement: Results lead with two numbers and a verdict
After the reveal the room SHALL show the average and the median as two large numbers and a consensus meter with words for the share of the cards cast on the most chosen card: Everyone agrees at 100%, Strong agreement from 75%, Some agreement from 50%, No agreement yet below. The meter SHALL be exposed as a meter whose text is its words.

#### Scenario: Divergent round
- **WHEN** six voters play 8, 5, 5, 13, 5 and ?
- **THEN** the average is 7.2 and the median 5 in large type and the meter reads "Some agreement" and 50%

#### Scenario: One voter
- **WHEN** one voter has played 8
- **THEN** the results show the average and the median and "Everyone agrees"

#### Scenario: Ordinal deck
- **WHEN** the deck is T-shirt sizes and the cards are S, M, M, L
- **THEN** the median is shown as the card M, no average is shown, and the meter is shown

### Requirement: Results show the distribution
The room SHALL show a distribution with one column per chosen card in deck order, its count above and its height proportional to the count, exposed as a list. Cards that are not numeric SHALL be counted in it and kept out of the average and the median. No number SHALL appear twice, and the most chosen card and the spread SHALL NOT be repeated as separate facts.

#### Scenario: The same round
- **WHEN** six voters play 8, 5, 5, 13, 5 and ?
- **THEN** the distribution has columns 5 (3), 8 (1), 13 (1) and ? (1), each with its count as text

#### Scenario: Not by colour
- **WHEN** the results are read by a screen reader or in greyscale
- **THEN** the consensus is given in words and every column has its count as text

#### Scenario: Only question marks
- **WHEN** every card of the round is "?"
- **THEN** the distribution shows one column, no average, median or suggestion is shown, and the results say there is no numbered card

### Requirement: Outliers are marked
The lowest and the highest card that is not the most chosen card SHALL be marked as outliers with an icon and words, on their seats and in the results, when the spread exceeds one step of the deck. With one voter, or when everybody agrees, there SHALL be none.

#### Scenario: A high card
- **WHEN** six voters play 8, 5, 5, 13, 5 and ?
- **THEN** "Highest: 13 (Cy)" is shown with its icon and Cy's seat carries the same icon, and the lowest card is not marked because 5 is the most chosen card

#### Scenario: Agreement
- **WHEN** every voter plays 8
- **THEN** no outlier line and no outlier icon are shown

### Requirement: The suggested card is an action
For the moderator the suggested card SHALL be a button "Use" followed by the card ("Use 5") that records it as the estimate of the round, which everybody then sees as "Estimate 5" with a check icon; a new round SHALL clear it. A voter SHALL see the suggestion as text. The suggestion SHALL NOT be applied by itself, look like an input, or be offered without a numeric or median card.

#### Scenario: Use the suggestion
- **WHEN** the moderator presses "Use 5" on a revealed round
- **THEN** every participant sees "Estimate 5" and the moderator's button is gone

#### Scenario: A voter
- **WHEN** a voter looks at a revealed round
- **THEN** the suggestion is text and there is no button

#### Scenario: Next round clears it
- **WHEN** the moderator opens the next round
- **THEN** no estimate is shown

### Requirement: The estimate is the moderator's alone
Every replica SHALL accept the decision of an estimate only from the moderator, once per revealed round, and only for a card of the deck, and SHALL ignore any other.

#### Scenario: A voter cannot decide
- **WHEN** a voter sends the decision of a round
- **THEN** every replica ignores it

#### Scenario: A card that is not in the deck
- **WHEN** the moderator's decision names a card that is not in the deck
- **THEN** every replica ignores it

### Requirement: At most one filled button
A person SHALL see at most one filled button in the room, and a voter none. Every labelled button SHALL have an icon at its left and a height of at least 44 px, 48 px for the primary on a phone. Language, theme, settings, help and the way back to RetroBoard SHALL be in the bar of the application (its profile dialog and its mark), not in the dock or the page.

#### Scenario: Count of filled buttons
- **WHEN** any state is shown to any role
- **THEN** it has at most one filled button and every labelled button has an icon and at least 44 px

#### Scenario: The bar of the application
- **WHEN** a person opens the start page, the name step or a room
- **THEN** the bar is the one of a board (the mark of RetroBoard that leads home, the tools at the right with Invite first as Share is on a board, the light or dark button and the avatar last), the avatar opens the profile dialog of every page (name, language, theme, settings, the guide of the page and the ways to give feedback), and the choice of light or dark persists on this device

#### Scenario: The same profile
- **WHEN** a person types a name on the name step
- **THEN** that name is the name of this browser: the avatar of the bar and the profile dialog show it, as they do after a name is typed on a board

### Requirement: The moderator's filled button follows the state
The moderator's filled button SHALL be Invite when alone and no card is in, Reveal once a card is in and the round is not revealed, and after the reveal Next round when the agreement is strong or full and Vote again when it is some or none. Vote again SHALL stay on the left and Next round on the right, the other being quiet, and neither SHALL glow.

#### Scenario: Strong agreement
- **WHEN** the round is revealed with at least 75% of the cards on one card
- **THEN** Next round is filled, Vote again is quiet and "Use 5" is quiet

#### Scenario: Disagreement
- **WHEN** the round is revealed with under 75% on the most chosen card
- **THEN** Vote again is filled and Next round is quiet, in the same places as before

#### Scenario: Alone
- **WHEN** the moderator is alone and no card is in
- **THEN** the filled button is Invite, and Reveal appears in its place with the first card

### Requirement: Invite in a sheet, never in the page
The room page SHALL NOT print its invite link or room key. An Invite button in the bar, the lobby's filled button and a ghost seat shown when alone SHALL open one sheet with the QR code of the participant link, a filled Copy link button that copies without displaying the address, Share where the browser offers it, and one muted line; closing it SHALL return the focus to the opener.

#### Scenario: Nothing printed
- **WHEN** the room is open and the sheet is closed
- **THEN** no element of the page contains the room link or any part of its fragment

#### Scenario: Copy
- **WHEN** a person opens the sheet and presses "Copy link"
- **THEN** the participant link, never carrying the moderator secret, is on the clipboard, the button says it was copied, and the address is not shown

#### Scenario: Focus
- **WHEN** the sheet is closed with Escape
- **THEN** the focus is back on the control that opened it

### Requirement: One status line and one hint
The room SHALL show one status line under the round ("2 of 6 voted", "Revealed", "Watching", "Reconnecting...", "The room is full") and SHALL NOT say "Connected", at most one muted hint line chosen by state and role, and no visible heading for the table, the hand or the results.

#### Scenario: Normal state
- **WHEN** the connection is live
- **THEN** the page does not say that it is connected

#### Scenario: One hint
- **WHEN** a voter has chosen and two voters are missing
- **THEN** the only hint is "Waiting for Dee and Eli." and no second muted line is shown

### Requirement: State changes are announced
The regions of the room SHALL be named for assistive technology, and the changes of state SHALL be announced politely, once each: the voted count, the reveal with the average, the median and the verdict, and the new round.

#### Scenario: Announcements
- **WHEN** a round is revealed and the next one is opened
- **THEN** a screen reader hears "Cards revealed. Average 7.2, median 5. Some agreement.", then "Round 3. Pick a card.", each once

### Requirement: The start page is one decision and one button
The start page SHALL offer a headline with the Beta tag once, one lead line, the deck gallery (a hero fan of the chosen deck and one tile per preset, with Fibonacci chosen), a "Make your own" tile that opens the deck builder, one muted privacy line and one filled "Create the room" button fixed at the bottom of a phone and at least 48 px high. Creating SHALL take one press.

#### Scenario: One press
- **WHEN** a visitor opens `/poker` and presses "Create the room"
- **THEN** the room opens with the Fibonacci deck and asks for a name

#### Scenario: A preset fills the chips
- **WHEN** the visitor chooses T-shirt
- **THEN** the hero fan shows XS, S, M, L, XL, XXL and ?, and no typed field is shown

#### Scenario: A custom deck
- **WHEN** the visitor builds a deck of the cards 1, 2, 4, 8 and ?
- **THEN** the hero fan shows exactly those cards, and a deck with a duplicate or a card of 7 characters is refused with a message and cannot be used

### Requirement: The cards and the room follow the active theme
The card face, the card back, the seats, the table and the results SHALL take their colours, radii and contrast from the tokens of the active theme (the nine themes, light and dark), exactly as a board does, on `/poker` as in the room. There SHALL be no colour picker anywhere in poker, and a room SHALL have no colour of its own. An event of an older version that carries a card colour SHALL still fold: the colour is ignored and the rest of the event counts.

#### Scenario: A theme
- **WHEN** the device's default theme is any of the nine, in light or dark
- **THEN** the card back is the lattice of that theme's accent, the text of the start page, the name step and the room keeps 4.5:1 (3:1 when large) and the edge of every card and empty slot keeps 3:1

#### Scenario: No picker
- **WHEN** the start page is shown
- **THEN** it has no section, swatch or field for a colour

#### Scenario: An older client
- **WHEN** a client of the first version of the card colours writes a hue with the deck
- **THEN** every replica ignores the hue, keeps the deck, and the room works

### Requirement: The name step has the look of the start page
The name step SHALL have one field prefilled with the name this browser uses, one muted line, and one filled "Join the room" button fixed at the bottom of a phone and at least 48 px high.

#### Scenario: Prefilled
- **WHEN** this browser has a name for boards
- **THEN** the field shows it and one press on "Join the room" joins

### Requirement: Content scales on a TV, chrome does not
On the wide and TV screen classes the sizes of the table, seats, avatars, cards, numbers and results text SHALL be multiplied by the type scale (1.125 and 1.5), while the bar, the menus and the sheets keep their sizes and their 44 px targets. A person who only watches SHALL see a larger table and no dock.

#### Scenario: TV
- **WHEN** the room is shown at 2560x1440
- **THEN** a card is 1.5 times the size of the same card on a laptop, and the bar's height and button sizes are unchanged

#### Scenario: Watching
- **WHEN** an observer opens the room on a TV
- **THEN** the table is larger and there is no dock

### Requirement: Results sit beside or under the table
On a laptop and wider the results SHALL sit beside the table; on a tablet in portrait they SHALL sit under it after the reveal. The page SHALL NOT scroll in any state on these screens, and the hand and the dock SHALL be inside the viewport.

#### Scenario: Laptop
- **WHEN** the room is revealed at 1280x800
- **THEN** the table is at the left, the results at the right and the dock under both, with no page scroll

#### Scenario: Tablet in portrait
- **WHEN** the room is revealed at 768x1024
- **THEN** the results are under the table and the dock is inside the viewport

### Requirement: WCAG 2.2 AA in nine themes
Every screen of the poker pages (start, name, lobby, voting, waiting, revealed) SHALL meet WCAG 2.2 AA in each of the nine themes in light and dark and pass axe, with every text, card edge and slot edge contrast measured. No component SHALL contain a hard-coded colour, a literal font size or an off-scale radius.

#### Scenario: Contrast
- **WHEN** the contrast spec runs the room in each of the nine themes in light and dark
- **THEN** no text is under 4.5:1 (3:1 for large text) and no card or slot edge is under 3:1

#### Scenario: Token audit
- **WHEN** the design-token test scans the poker components
- **THEN** it finds no hex colour, no off-scale font size and no off-scale radius

### Requirement: Keyboard, focus and forced colours
The hand SHALL be a radio group operated with the arrow keys and by the typed names of cards (5, 1 then 3 for 13, ?); the focus order SHALL be the bar, the seats, the results and the dock; every control SHALL show a focus ring and have a 44 px target; under forced colours the edges and the chosen card SHALL stay visible.

#### Scenario: Keyboard only
- **WHEN** a person plays a round with the keyboard only
- **THEN** they move through the hand with the arrow keys, pick a card, reach Reveal, hear the reveal announced and read the results in the focus order above

#### Scenario: Forced colours
- **WHEN** the page is shown with forced colours
- **THEN** the card edges and the chosen card are still visible

### Requirement: Language, length and the pseudo-locale
Every string of the poker pages SHALL have an `fr` and an `en` key, French being the source, and `?lang=pseudo` SHALL lengthen them like every other page. Nothing SHALL overflow sideways and no control SHALL be cut off at 360, 390, 768 and 1440 px in French, English and the pseudo-locale, with 24-character names and 8 voters.

#### Scenario: Pseudo-locale
- **WHEN** `/poker?lang=pseudo` and a room with `?lang=pseudo` are opened
- **THEN** the poker strings are lengthened by about 40% and the overflow spec finds nothing wider than its box

#### Scenario: French on a small phone
- **WHEN** the room is revealed in French on a 360x640 phone with 8 voters
- **THEN** the results fit as in English and no label is cut

### Requirement: One-click private room
A person SHALL be able to start a poker room with a name and a deck and no account, and share it by link, QR code or short code. The room SHALL use end-to-end encryption with the key in the link fragment, SHALL store nothing on the service, and SHALL let others join with a name only.

#### Scenario: Start and join
- **WHEN** a person starts a room and a colleague opens the shared link
- **THEN** the colleague joins by giving a name and sees the same table, with no account on either side

#### Scenario: What the service sees
- **WHEN** a round is played
- **THEN** the relay carries only ciphertext, sizes and timing and keeps nothing after the last participant leaves

### Requirement: Found from the product and marked beta
Scrum Poker SHALL be in every build of the application, reachable from the landing page and from the menus that lead to boards, marked "Beta" in words, in French and in English, without being loaded by the landing page or by a board. A poker room link opened or pasted where a board link is expected SHALL open the poker room.

#### Scenario: From the landing page
- **WHEN** a visitor presses "Scrum Poker" on the landing page
- **THEN** the start page opens with a deck already chosen and one button to create the room

#### Scenario: A poker link in the join field
- **WHEN** a person pastes a poker room link in the join field of the landing page, or opens it as a board address
- **THEN** the poker room page opens with the same fragment and asks for a name

#### Scenario: A reload
- **WHEN** a participant reloads the room page after picking a card
- **THEN** the seat, the role and the card come back, and the card is sent again if the relay no longer holds it

### Requirement: Sealed cards revealed together
A voter's card SHALL stay hidden from every other participant, including a modified client, until the moderator reveals the round, and the reveal SHALL show every card to everyone at once. The table SHALL show who has voted without showing the value. The moderator's own device holds the key of the round and is trusted not to read cards early; the interface SHALL never show a card before the reveal and the help SHALL say who is trusted.

#### Scenario: Before the reveal
- **WHEN** three of four voters have chosen a card
- **THEN** the table shows three face-down cards and one waiting seat, and no value is visible to anyone, and no voter's client can open another voter's card

#### Scenario: Reload mid-round
- **WHEN** a voter reloads the page after choosing a card
- **THEN** their own card is still selected for them and nobody else can see it

#### Scenario: After the reveal
- **WHEN** a round is revealed
- **THEN** a vote can no longer be changed and a re-vote starts a new round of the same story

### Requirement: Results for the discussion
After a reveal the room SHALL show the average, median, mode and spread of the numeric cards, a consensus meter with its text, the lowest and highest cards highlighted with a timer for their explanation, and a suggested estimate that is the card nearest to the median and is never applied by itself. Cards that are not numeric SHALL be counted and excluded from numeric statistics.

#### Scenario: Divergent votes
- **WHEN** the cards are 2, 3, 3 and 13
- **THEN** the median is 3, the 13 is highlighted as the highest card and the suggestion is 3

#### Scenario: Question mark
- **WHEN** one voter plays "?"
- **THEN** it is shown and counted as a non-numeric card and the statistics use the other cards

#### Scenario: Not by colour alone
- **WHEN** the consensus meter is shown
- **THEN** its value is also given in words

### Requirement: Stories and decisions
A moderator SHALL manage a list of stories (typed or pasted one per line), select the current story, record the final estimate, and move to the next story. Earlier rounds of a story SHALL stay visible in its history. A session summary SHALL list stories, estimates, the total and the rounds each took.

#### Scenario: Paste a list
- **WHEN** a moderator pastes ten lines
- **THEN** ten stories are added in order

#### Scenario: Decide
- **WHEN** the moderator decides 5 for the current story
- **THEN** every participant sees the story as estimated at 5 and the next story can be selected

### Requirement: Decks
The room SHALL offer Fibonacci, modified Fibonacci, T-shirt sizes, powers of two, hours and days, each with a "?" card and no coffee card, and SHALL let the moderator build a custom deck of 2 to 24 different cards of at most 6 characters in the deck builder (or import it from a typed list). A team's default deck SHALL be kept in the local team space. The moderator SHALL switch the deck from the room, and a round with no ballot follows the new deck at once.

#### Scenario: Custom deck
- **WHEN** a moderator builds the cards 1, 2, 4, 8 and ?
- **THEN** the hand shows exactly those cards in that order

#### Scenario: Invalid deck
- **WHEN** a custom deck has fewer than two cards or a duplicate card
- **THEN** it is refused with a message and the previous deck stays

#### Scenario: Switch in the room
- **WHEN** the moderator opens the deck sheet and uses another deck while ballots are in
- **THEN** the deck applies from the next round and the current ballots are kept

### Requirement: Roles and limits
The creator SHALL moderate by default and MAY transfer the role or let everyone moderate. Observers SHALL watch without a card. A room SHALL cap its voters at 20 (the figure of ADR-0042, chosen inside the 30 connections of a room so that the relay fallback stays inside its budgets), and every replica SHALL apply the cap the same way.

#### Scenario: A voter cannot reveal
- **WHEN** a voter tries to reveal or decide while one moderator is set
- **THEN** the action is refused

#### Scenario: Room full
- **WHEN** a voter joins a room that already has 20 voters
- **THEN** they are offered to join as an observer, and a card they send anyway is ignored by every participant

#### Scenario: Moderator changes in the middle of a round
- **WHEN** the moderator role is transferred while cards are sealed and not yet revealed
- **THEN** the round starts again with the new moderator and the voters choose again

### Requirement: Accessible and themed table
The hand SHALL be operable by keyboard (a radio group, and the keys typed name a card: 5 picks the card 5, 1 then 3 picks 13, x then l picks XL), the table and results SHALL meet WCAG 2.2 AA, motion SHALL respect reduced-motion settings, and the cards and table SHALL use the retro themes.

#### Scenario: Keyboard only
- **WHEN** a person plays a round using only the keyboard
- **THEN** they can pick a card, see the reveal announced and read the results

### Requirement: Rooms in the library and exports
A paused or finished room SHALL appear in the local library and sync with the encrypted vault like a board, and its summary SHALL be exportable as text, CSV and JSON through the export doors, with story titles never readable in any synced or exported file the person did not choose to make readable.

#### Scenario: Reopen
- **WHEN** a person opens a finished room from the library
- **THEN** they see its stories, estimates and rounds

#### Scenario: CSV
- **WHEN** a person exports the summary as CSV
- **THEN** each story is a row with its key, title and final estimate in a layout a Jira CSV import accepts

### Requirement: A card shows where it sits on the scale
A card of a scale SHALL be drawn in two zones that never overlap: a picture of its place on the scale, derived from its rank among the scale cards and from the look of the deck, and its label, which is always present. The label SHALL be the card's accessible name and the picture SHALL be decorative and SHALL add no information the label does not give. A special card SHALL be drawn as its glyph alone, with its word as accessible name.

#### Scenario: Bigger looks bigger
- **WHEN** the Fibonacci deck is shown with the Spiral look
- **THEN** the picture of each scale card contains the picture of the card before it, and the 13 shows a larger tiling than the 8

#### Scenario: The label carries everything
- **WHEN** a card is read by a screen reader, shown in greyscale, or shown with forced colours
- **THEN** its label is present and sufficient, the picture is hidden from assistive technology, and nothing the picture said is lost

#### Scenario: Pictures by rank
- **WHEN** a custom deck "1, 2, 4, 5, 20" wears the Cairn look
- **THEN** its five cards are drawn with 1 to 7 stones by rank, evenly, and each label is unchanged

#### Scenario: Two zones
- **WHEN** a card is shown at 46 px and at 72 px wide
- **THEN** the picture and the label occupy separate zones, the label reads at 4.5:1 or better, and corner values are present only from 56 px

### Requirement: Plain cards on request
A person SHALL be able to turn the pictures off for themselves. The cards on their screen SHALL then be drawn with the plain look (the label alone), and the room's deck, its look and what other people see SHALL NOT change.

#### Scenario: Plain for me
- **WHEN** a person turns on "Plain cards" in a room whose deck has the Spiral look
- **THEN** their cards show labels only, and another participant still sees the pictures

### Requirement: Seven deck families
The room SHALL offer eight decks, each with its own look and its default special cards: Fibonacci with the Spiral look, modified Fibonacci with Cairn, T-shirt sizes with Tee, powers of two with Doubles, linear (1 to 10) with Peaks, complexity (1 to 5) with Peaks, time (1h, 2h, 4h, 1d, 2d, 3d, 4d, 5d, 1w, 2w) with Hourglass, and confidence (1 to 5) with Focus. Every picture SHALL be generated from tokens and inline vector paths, with no image file, no remote asset and no hard-coded colour.

#### Scenario: The presets
- **WHEN** the gallery is opened
- **THEN** it offers the eight decks in that order, Fibonacci chosen, each with its look, and the first card of the Fibonacci deck is 0 and the last is 89

#### Scenario: Linear
- **WHEN** the moderator chooses the linear deck
- **THEN** the hand shows 1, 2, 3, 4, 5, 6, 7, 8, 9 and 10 followed by the special cards

#### Scenario: Four and five days
- **WHEN** the moderator chooses the time deck
- **THEN** the hand shows 4d and 5d between 3d and 1w

#### Scenario: Doubling is the picture
- **WHEN** the Doubles card 16 and the card 8 are compared
- **THEN** the 16 fills twice as many cells of the grid as the 8

#### Scenario: A deck wears any look
- **WHEN** a custom deck is given the Hourglass look
- **THEN** each scale card shows its share of sand by rank, whatever its label

#### Scenario: No image
- **WHEN** the poker pages are built
- **THEN** no card picture is an image file, a remote asset or a data URI, and the glyphs are paths drawn with theme tokens

### Requirement: Special cards replace the coffee card
A deck SHALL be able to contain these special cards, in this fixed order after its scale: "Need more information" (the `?` card), "Pass", "Split it" and "Already known". The coffee card SHALL NOT be offered in any preset, in the builder or in the special-card toggles. A room that already has the coffee card SHALL keep it, drawn as a retired special card named "Break".

#### Scenario: Preset special cards
- **WHEN** the Fibonacci deck is chosen
- **THEN** its special cards are "Need more information" and "Split it", and the coffee card is not among its cards

#### Scenario: Adding Pass
- **WHEN** a moderator turns on "Pass" in the special cards before creating the room
- **THEN** the hand shows the scale, then Need more information, Split it and Pass, in the fixed order

#### Scenario: An older room
- **WHEN** a room created before this change is opened and its deck contains the coffee card
- **THEN** the card still plays, is drawn by the special-card family and is named "Break", and it is counted as a card that is not a number

### Requirement: Special cards count in their own way
The results SHALL keep every special card out of the average, the median, the mode, the spread and the suggestion. A Pass SHALL count as a ballot (the automatic reveal does not wait for it) and SHALL NOT count as a card cast; Need more information, Split it and Already known SHALL count as cards cast. The results SHALL name who played each special card.

#### Scenario: Names of the cards
- **WHEN** six voters play 8, 5, 5, ?, 13 and Pass
- **THEN** five cards are cast, the average and median are those of 8, 5, 5 and 13, a line says who needs more information, a muted line says who passed, and the consensus is the share of the most chosen card among the five

#### Scenario: Pass does not delay the reveal
- **WHEN** every voter has played a card and one of them is Pass, and the automatic reveal is on
- **THEN** the round reveals, and the Pass is shown as a column with its count in the distribution

#### Scenario: Only special cards
- **WHEN** every card of the round is a special card
- **THEN** no average, median or suggestion is shown and the special lines are

### Requirement: A majority of special cards says so
When at least half of the cards cast are Split it or Already known, the verdict SHALL say so in words and the suggested card SHALL NOT be offered as an action.

#### Scenario: Most say split
- **WHEN** four of six voters play Split it
- **THEN** the verdict says most voters want to split the story, "Use" is not offered, and Vote again is the filled button

### Requirement: A look travels in its own command
The moderator SHALL write the look and the name of the deck with a command of its own, separate from the deck's labels, accepted only from the moderator, only for a known look and a name of at most 24 characters, applied from the next round, and frozen in each round when it opens. A client that does not know the command SHALL keep and forward it, fold nothing, and show plain cards with the right labels.

#### Scenario: Only the moderator
- **WHEN** a voter sends a deck look
- **THEN** every replica ignores it

#### Scenario: Frozen in the round
- **WHEN** the moderator changes the look while a round is open
- **THEN** the open round keeps its look and the next round uses the new one, on every replica

#### Scenario: An older client
- **WHEN** a client that does not know the look command is in the room
- **THEN** it reads the same cards as everybody, in the plain look, and its votes open to the same cards as before

#### Scenario: An older room
- **WHEN** a room whose rounds have no look is replayed
- **THEN** every such round is drawn with the plain look

### Requirement: Each theme has its own card skin
Every theme of the themes package SHALL have a card skin that restyles the face and the back of every card: the edge, the corner, the back pattern, a tint of the face and the stroke of the pictures, made only from theme tokens. A theme with no skin SHALL fail the tests. In every theme, in light and dark, a card's edge and an empty slot's edge SHALL have a contrast of at least 3:1, a label 4.5:1, and the two tones of a back SHALL be told apart at 3:1.

#### Scenario: One card per theme
- **WHEN** the same card back is shown in each theme
- **THEN** no two backs use the same pattern and corner and edge combination, and each uses only that theme's tokens

#### Scenario: A new theme
- **WHEN** a theme is added to the themes package without a card skin
- **THEN** a test fails and names the theme

#### Scenario: Contrast
- **WHEN** the contrast spec runs the hand, a seat and a card back in each theme in light and dark
- **THEN** no label is under 4.5:1 and no edge, slot edge or back tone pair is under 3:1

### Requirement: The deck gallery
The start page SHALL show the chosen deck as a large fan of five real cards with its name, one line of purpose and its count, and every deck as a small fan of three cards that can be tapped to choose it. The tiles SHALL be a radio group named by the deck's name, count and range, the chosen tile SHALL be shown by a ring, a check and a lifted fan, and Fibonacci SHALL be chosen by default so that creating a room takes one press.

#### Scenario: One press
- **WHEN** a visitor opens the start page and presses "Create the room"
- **THEN** the room opens with the Fibonacci deck in the Spiral look and asks for a name

#### Scenario: Tap to choose
- **WHEN** the visitor taps the T-shirt tile
- **THEN** the hero fan shows the cards XS, S, L, XL and XXL (the scale cards at the positions of the fan: the first, the second, the fourth, the fifth and the last of six), the tile is ringed and checked, and the room created next has the T-shirt deck

#### Scenario: Keyboard
- **WHEN** the visitor focuses the tiles and presses the arrow keys
- **THEN** the choice moves with the focus and is announced as the deck's name and card count, and Tab leaves the group

#### Scenario: Reduced motion
- **WHEN** the person prefers reduced motion and chooses another tile
- **THEN** the hero fan changes with no animation

#### Scenario: Fan positions
- **WHEN** the Fibonacci deck is chosen
- **THEN** the large fan shows the cards 0, 3, 8, 34 and 89 (the first, a quarter of the way, the middle, three quarters and the last of the scale)

#### Scenario: A phone
- **WHEN** the start page is shown on a 390 px phone
- **THEN** the tiles are one snapping row with the next tile peeking

### Requirement: No typed list on the start page or in the room
The start page and the room SHALL NOT offer a text field in which the cards of a deck are typed as a list separated by commas. A deck SHALL be made with the builder, and a list of text SHALL define cards only through the advanced import of the builder.

#### Scenario: Make your own
- **WHEN** the visitor opens the start page
- **THEN** there is no field labelled with commas, and a plus tile "Make your own" opens the builder

#### Scenario: A French half
- **WHEN** a person types 0,5 as the label of a card in the builder
- **THEN** the card is "0,5" refused as containing a comma, in words, and no second card is made

### Requirement: The builder makes a deck of cards
The builder SHALL show the deck as a strip of cards ending with a plus tile, a live preview of the selected card, and let the person add a card with the plus tile (which proposes the next value of a numeric run), edit its label in place on the preview, reorder cards, remove cards, choose a look and turn special cards on and off. It SHALL edit a copy: nothing changes until the person uses the deck. A deck SHALL have 2 to 24 cards of at most 6 characters.

#### Scenario: The plus tile proposes
- **WHEN** the deck ends with 13 and 21 and the person presses the plus tile
- **THEN** a card "34" is added, selected, with the cursor in its label

#### Scenario: Edit in place
- **WHEN** the person types "40" in the label of the selected card
- **THEN** the preview and the card in the strip show "40" as they type

#### Scenario: Nothing until use
- **WHEN** the person closes the builder with the close button
- **THEN** the deck of the start page is unchanged

#### Scenario: The limits
- **WHEN** the person tries to remove cards below two, or add above 24
- **THEN** the remove button says a deck needs 2 cards, and the plus tile says a deck holds 24

### Requirement: Cards can be moved without dragging
The builder SHALL let a person reorder cards by dragging with a pointer (a long press on touch), by keys (Alt with the arrow keys, Home and End) and by an Earlier and a Later button, and SHALL announce each move politely with the card and its new position. Removing a card SHALL offer an undo for 8 seconds.

#### Scenario: By keys
- **WHEN** the person selects the card 5 in a deck of 11 and presses Alt+ArrowLeft
- **THEN** the card moves one place earlier and a live region says "5 moved to position 3 of 11"

#### Scenario: By button
- **WHEN** a screen-reader user presses "Later" on a selected card
- **THEN** the card moves one place later with no dragging

#### Scenario: Undo a removal
- **WHEN** the person removes the card 13 and presses "Undo" within 8 seconds
- **THEN** the deck is as before the removal

### Requirement: Problems are said in words
Every problem of a deck SHALL be said in one sentence that names the card and says what to do, SHALL be shown on the card with an outline and an icon (not by colour alone), SHALL be announced once, and SHALL NOT remove the picture of the deck. Using a deck with a problem SHALL move the focus to the first problem.

#### Scenario: A duplicate
- **WHEN** two cards both say 5
- **THEN** the sentence "Two cards say 5. Each card needs its own name." is shown, both cards are outlined with an alert icon, and the strip is still drawn

#### Scenario: Too long
- **WHEN** a card says "extra-large"
- **THEN** the sentence names "extra-large", says it is 11 characters and a card holds 6, and offers no other control to fix it than the label

#### Scenario: Use with a problem
- **WHEN** the person presses "Use this deck" while a problem exists
- **THEN** the deck is not used, the focus moves to the first problem card and its sentence is announced

#### Scenario: Reserved word
- **WHEN** the person types "~split" as a label
- **THEN** the sentence says it is a special card to add from Special cards, and no card is made of it

#### Scenario: Every kind of problem
- **WHEN** a deck has fewer than 2 cards, more than 24, an empty label, a label of more than 6 characters, a duplicate, a comma or a control character, or a special word typed by hand
- **THEN** each has its own sentence that names the card or the count

### Requirement: A list can be imported as an advanced option
A menu item of the builder SHALL open an import dialog that accepts a list separated by newlines, tabs, semicolons or commas, shows the parsed cards and their problems before anything changes, and offers "Replace the deck" and "Add to the deck". A list of more than 24 cards SHALL be refused whole with the count, never cut.

#### Scenario: Newlines
- **WHEN** the person pastes three lines "1", "0,5" and "2"
- **THEN** the dialog shows three cards, the second being "0,5" with its comma problem

#### Scenario: A comma list on one line
- **WHEN** the person pastes "1, 2, 4, 8"
- **THEN** four cards are shown

#### Scenario: Too many
- **WHEN** the person pastes 30 lines
- **THEN** the dialog says "30 cards found. A deck holds 24." and neither button changes the deck

### Requirement: Looks and special cards are chosen visually
The builder SHALL offer the eight looks as radio tiles that each draw a mini card with the deck's own labels, and the four special cards as toggles shown as their own small cards with their words. The preview and the strip SHALL change at once, and the preview SHALL offer the face and the back of the card in the theme's skin.

#### Scenario: A look
- **WHEN** the person picks the Tee look
- **THEN** the strip and the preview draw each card as a shirt of its rank at once

#### Scenario: Special toggles
- **WHEN** the person presses the "Pass" toggle
- **THEN** it is pressed, the card appears after the scale in the strip, and pressing it again removes it

### Requirement: Decks are kept in the team space
A person SHALL be able to save a deck to the current team's decks, at most 12 per team, and to edit, duplicate, rename, make default and delete a saved deck. A saved deck SHALL appear in the gallery after the presets with the team's badge, and a team's default deck SHALL be chosen when the start page opens. Saved decks SHALL stay on the device, be sealed with the rest of the workspace and travel only with the encrypted vault.

#### Scenario: Save and reuse
- **WHEN** a person builds "Backend sizes", saves it to their team and opens the start page again
- **THEN** the deck is a tile after the presets with the team's badge, and choosing it creates a room with those cards

#### Scenario: Default deck
- **WHEN** the team's default deck is "Backend sizes"
- **THEN** the start page opens with it chosen and its fan in the hero

#### Scenario: Nothing in the clear
- **WHEN** a deck named with a canary string is saved with a connected sync target
- **THEN** the canary appears in no object of the target and in no relay frame

### Requirement: The deck travels with the room
The moderator's deck SHALL be written into the room before the first round, so that every participant sees the same cards in the same look and in their own theme's skin, and SHALL NOT be sent to a participant as a file or a link. A participant SHALL be able to read the deck's cards and the meaning of its special cards from the room, and save it to their own team's decks on their device alone.

#### Scenario: Same cards for everybody
- **WHEN** a moderator creates a room with a custom deck and a second person joins
- **THEN** both see the same cards in the same order and the same look

#### Scenario: Keep a room's deck
- **WHEN** a participant opens the deck sheet and presses "Save to my team's decks"
- **THEN** the deck is in their team's decks and no event is sent to the room

### Requirement: The deck can be switched between rounds
The moderator SHALL be able to switch the deck from the room's menu in the lobby and between rounds, with the same gallery. The new deck SHALL apply from the next round, a round in progress SHALL keep its deck, and when the open round has no card in it the moderator SHALL be able to start a new round with the new deck at once. A voter SHALL NOT be able to switch the deck.

#### Scenario: Between rounds
- **WHEN** the moderator switches from Fibonacci to T-shirt after a reveal and starts the next round
- **THEN** every participant's hand is the T-shirt deck in round 3 and round 2 still shows its Fibonacci cards

#### Scenario: Cards are in
- **WHEN** the moderator opens the switch while two cards are in the open round
- **THEN** the button says it applies from the next round, and the round's hand does not change

#### Scenario: No cards yet
- **WHEN** the moderator opens the switch in an open round with no card in it
- **THEN** the sheet offers to start a new round with the new deck, and doing so replaces the empty round for everybody

#### Scenario: A voter
- **WHEN** a voter opens the room's menu
- **THEN** "Deck" opens a read-only view with no switch

### Requirement: The hand shows scale and special cards together
A deck of up to 14 scale cards and up to 4 special cards SHALL wrap in centred rows with the special cards after the scale, set apart by a gap and a divider; a deck of 15 to 24 scale cards SHALL be one snapping row. At 390x664 the Fibonacci deck with its special cards SHALL fit in two rows and a deck with all four special cards in three, every card at least 44x44 px, without scrolling the page. The line under the hand SHALL name the chosen or focused special card.

#### Scenario: Fibonacci on a phone
- **WHEN** a voter opens a round of the Fibonacci deck on a 390x664 phone
- **THEN** the 13 cards wrap in two rows (7 and 6), the special cards are set apart at the end, every card is at least 44x44 px and the page does not scroll

#### Scenario: All four special cards
- **WHEN** the deck has 11 scale cards and four special cards at 360x640
- **THEN** the hand is three rows, the dock and the buttons are inside the viewport and the page does not scroll

#### Scenario: Caption of a special card
- **WHEN** a voter on a touch phone plays "Split it"
- **THEN** the line under the hand says "You played: Split it" and the card is lifted, ringed and checked

### Requirement: Deck words in French and English, within their boxes
Every string of the gallery, the builder, the special cards and the looks SHALL have an `fr` and an `en` key, French being the source. Nothing SHALL overflow sideways or be cut off at 360, 390, 768 and 1440 px in French, English and the pseudo-locale, with 24-character deck names and 24 cards.

#### Scenario: A long deck name
- **WHEN** a saved deck is named with 24 characters
- **THEN** its tile shows one line with an ellipsis and its accessible name is the full name

#### Scenario: Twenty-four cards on a phone
- **WHEN** the builder holds 24 cards at 360x640 in French
- **THEN** the strip wraps, the footer button is inside the viewport and no label is cut

### Requirement: The new code is lazy and small
The glyphs, the skins, the gallery, the builder, the import and their strings SHALL be loaded only with the poker pages, SHALL add at most 24 kB gzip in all to the total bundle, and SHALL add nothing to the entry chunk.

#### Scenario: Budget
- **WHEN** the bundle budget runs after the last task of this change
- **THEN** the entry chunk is unchanged and the total grew by 24 kB gzip or less

#### Scenario: Other pages
- **WHEN** the landing page or a board is opened
- **THEN** no code of the gallery, the builder or the glyphs is requested

### Requirement: A poker room keeps the product's design language
Every surface of a poker room except the cards and the deck tiles SHALL be made of the product's own components, classes, tokens and patterns: the toolbar, `Dropdown` menus, dialogs, `.btn` buttons, `ToggleSwitch`, `.chip` and `.seg` choices and the share panel. No poker component SHALL define its own bar, menu, dialog, button, chip, panel or notice, or contain a hard-coded colour, a literal font size or an off-scale radius.

#### Scenario: A guard
- **WHEN** the design guard tests scan the poker pages and components
- **THEN** they find no local rule for a button, chip, panel, notice or toolbar that the shared stylesheet or a shared component already provides

#### Scenario: Same menus
- **WHEN** a person opens the room's overflow menu and a board's
- **THEN** both are the same `Dropdown` with the same language and light-or-dark items, in the same order, and a bottom sheet on a phone

### Requirement: One session underneath
A poker room SHALL run on the board session: the shared transport (peer-to-peer links with the relay as fallback), the local replica and the live presence, with a send that takes any event body. A reload, a closed tab, offline use and a relay restart SHALL keep the room's history and the person's own card, and the relay SHALL remain unable to tell a room's kind.

#### Scenario: Reload
- **WHEN** a participant reloads the room page in the middle of a round after playing a card
- **THEN** the room reopens from the local copy, the seat and the own card are kept, and no card is shown to anyone before the reveal

#### Scenario: Relay restart
- **WHEN** the relay forgets the room while two people are in it
- **THEN** their replicas re-seed it and the round continues

#### Scenario: Frames
- **WHEN** a scripted room runs before and after the move to the shared transport
- **THEN** every frame still has the five fields, no frame contains a word of the room's vocabulary, and the count of frames for the same actions is not larger than before plus the presence frames of a board

### Requirement: The own card is sealed at rest
A voter's signing seed and own card SHALL be kept on the device sealed with the device key, and SHALL NOT be kept in clear in the tab's storage.

#### Scenario: Storage
- **WHEN** a voter has played a card and the page's storage is read
- **THEN** no entry contains the card, the round, or the seed in clear

### Requirement: Poker rooms are library entries
A poker room SHALL be an entry of the person's library with a kind, the team, the role (facilitator or moderator), the last activity and the same actions as a board (open, archive, forget). The library SHALL offer a filter between all entries, retros and estimations. The kind SHALL be an optional field, absent for a board, and an older reader SHALL list the entry as a board that opens the same link.

#### Scenario: Listed
- **WHEN** a person creates a room, closes the tab and opens the library
- **THEN** the room is listed with the estimation icon and label, its team and its role, and opening it reopens the room with its keys

#### Scenario: Filter
- **WHEN** the person chooses "Estimations"
- **THEN** only rooms are listed

#### Scenario: Synced
- **WHEN** a sync target is connected and a room is created
- **THEN** the entry reaches the target sealed, the title of a story appears in no object of the target in clear, and a second device lists the room

#### Scenario: An older reader
- **WHEN** a client that does not know the kind field reads the library
- **THEN** the entry is listed as a board, and opening it lands in the poker room through the existing hand-off of a poker link

### Requirement: One share panel and every join path
The share panel of a poker room SHALL be the board's share dialog with the room's wording: the participant link (never the moderator secret), the QR code, the invite templates by chat and e-mail, the passcode to copy, the short code with the approval prompt, the moderator link card and the confirmation words. A person SHALL be able to join with the landing page's field (a pasted link or a short code) and with the QR scanner.

#### Scenario: Share
- **WHEN** the moderator opens the share dialog of a room
- **THEN** it shows the same sections as a board's with the room's words, copies the participant link without the moderator secret, and shows the passcode only to be copied

#### Scenario: Join by code
- **WHEN** a person types the short code on the landing page and the moderator approves
- **THEN** the person opens the room, and the relay only saw the code, the room id and ciphertext

#### Scenario: Scan
- **WHEN** a person scans the QR code of a room
- **THEN** the room opens, asking for a name only if this device has none

### Requirement: A passcode and moderation, as for a board
A poker room SHALL propose a generated passcode by default, SHALL require an informed confirmation to create one without, SHALL ask for it when a person opens the link without it, and SHALL remember it with the local copy. "Everyone moderates" SHALL be an advanced switch, off by default for a room, that sets the board's open-facilitation setting; the round key SHALL stay with whoever opens a round.

#### Scenario: By default
- **WHEN** a moderator creates a room and leaves the form as proposed
- **THEN** the room has a generated passcode, and a person who opens the link without it is asked for it and can retry

#### Scenario: Without
- **WHEN** the moderator clears the passcode
- **THEN** a confirmation states the risks, and the room is created only if the moderator confirms

#### Scenario: Everyone moderates
- **WHEN** the switch is on and a participant opens a round
- **THEN** only that participant's device can reveal it, and a participant who did not open it cannot

### Requirement: Seats are people
A seat SHALL show the person's name and avatar hue from the identity store, SHALL show their presence (here, away or reconnecting), SHALL keep the crown for the moderator, and SHALL tell two people with the same name apart. A person whose device has a name SHALL enter without a name step, and a person without one SHALL be asked once. Rename, hide and remove SHALL be available from the participants menu with the board's wording and effects.

#### Scenario: Known name
- **WHEN** a person who has a name for boards opens a room link
- **THEN** they enter directly and their seat shows that name and their chosen hue

#### Scenario: Presence
- **WHEN** a participant closes their tab
- **THEN** their seat shows that they are away, keeps their voted mark, and is not removed

#### Scenario: Two Anns
- **WHEN** two participants are both called Ann
- **THEN** their seats carry a small rank that tells them apart, as on a board

#### Scenario: Remove
- **WHEN** the moderator removes a participant
- **THEN** the participant's events are ignored by every replica and their client leaves the room

### Requirement: The room has the product's tools
A poker room SHALL offer the shared chat, the shared timer (as the countdown before a reveal and as a break), talk time (the highest and lowest voters of a revealed round can be asked to explain), the presentation announcement, the activity feed, the shortcuts and help dialog, the attention and notification settings, the reveal sound and density and zoom, each as the board's own component with the board's settings and privileges. The coffee card SHALL NOT come back: a break is a timer.

#### Scenario: A break
- **WHEN** the moderator starts a five-minute break from the timer
- **THEN** every participant sees the countdown, and no card is involved

#### Scenario: Please explain
- **WHEN** a round is revealed and the moderator asks the highest voter to explain
- **THEN** the speaking turn starts with the budget of the room's talk-time setting and every participant sees it

#### Scenario: Away
- **WHEN** a participant is in another tab and a round opens
- **THEN** if they enabled it, the tab shows the attention dot and, with permission, a local notification, and nothing is pushed by a server

#### Scenario: Shortcuts
- **WHEN** the moderator presses R in a round with a card in
- **THEN** the round is revealed, and the help dialog lists R, N and V beside the board's shared shortcuts

### Requirement: The results use the shared charts
The distribution and the consensus of a revealed round SHALL be drawn with the shared bar chart and gauge components, with the same text alternatives, and the round history of a session SHALL be a panel in the product's list pattern.

#### Scenario: Distribution
- **WHEN** six voters play 8, 5, 5, 13, 5 and ?
- **THEN** the distribution is a list of rows through the shared bar chart with the card, its count as text and a bar, and no number is told by colour alone

### Requirement: Stories can come from a board
The moderator SHALL be able to add stories to a room from a board of the person's library, choosing from its open actions and its notes by column, with a preview before anything is added. The board's local copy SHALL be read on this device only, nothing SHALL be sent to the board, and the stories SHALL be added in batch events within the relay's budgets.

#### Scenario: From a retro
- **WHEN** the moderator picks three open actions of a library board and confirms the preview
- **THEN** three stories are added to the room, paced within the frame budget, and the board receives nothing

#### Scenario: A board with no local copy
- **WHEN** the board's local copy is not on this device
- **THEN** the picker says so and offers to open the board first

### Requirement: Estimating from a board and back
The menu of an action and of a note on a board SHALL offer "Estimate", which starts the estimation phase of that board for the item, and "Estimate in a room instead", which creates a room seeded with the item. A room started from a board SHALL be able to send its decided estimates to the board's estimates and SHALL show "Back to the retro" in its menu. A board that cannot accept them SHALL say so and offer the export.

#### Scenario: In a room instead
- **WHEN** a facilitator chooses "Estimate in a room instead" on an action
- **THEN** a room opens with that action as its story and a link back to the board

#### Scenario: Send back
- **WHEN** the moderator of such a room presses "Send estimates to the retro" and the board accepts
- **THEN** the board shows the estimates on those items

#### Scenario: Not accepted
- **WHEN** the board is closed or the person lacks the right to write the estimates
- **THEN** the room says so and offers the export of the estimates

### Requirement: Language and pseudo-locale through the shared loader
Every string of a poker room SHALL have an `fr` and an `en` key, French being the source, SHALL load lazily with the poker pages through the product's shared translate and pseudo-locale functions, and SHALL be lengthened by `?lang=pseudo` like every other page.

#### Scenario: Pseudo
- **WHEN** a room is opened with `?lang=pseudo`
- **THEN** its strings are lengthened and nothing overflows at 360, 390, 768 and 1440 px

### Requirement: Nothing is tracked
A poker room SHALL NOT use analytics, trackers, cookies, remote fonts, remote images or a third-party origin, and no shared piece reused by a poker room SHALL add one.

#### Scenario: Network
- **WHEN** a room is played end to end with the network observed
- **THEN** the only requests are to the site's own origin and its relay, and the CSP reports no violation

### Requirement: The entry chunk does not grow
The poker integration SHALL add nothing to the entry chunk that it does not remove from it, and at most 20 kB gzip to the total bundle, loading its room tools and exporters lazily with the poker pages. A task that must grow the entry SHALL name the budget line it needs.

#### Scenario: Budget
- **WHEN** the bundle budget runs after the last task of this change
- **THEN** the entry chunk is no larger than before and the total grew by 20 kB gzip or less

#### Scenario: Other pages
- **WHEN** a board or the landing page is opened
- **THEN** no code of the room's tools or exporters is requested

### Requirement: Sealed card on a post-quantum room
In a poker room created with a `q` link, each sealed card SHALL be sealed to a hybrid round key (X25519 and ML-KEM-1024) derived for that round, and the reveal SHALL still publish only the private half of that round's key.

#### Scenario: Round key is per round
- **WHEN** a round is revealed
- **THEN** the published key opens the cards of that round and no other, and the cards were never readable before the reveal by anyone who holds only the link

### Requirement: The room menu shares the board menu's items and icons
The poker room's overflow menu SHALL show the items it shares with a board's overflow menu (share, language, light or dark, density, zoom, attention and notifications, shortcuts and help, export, leave) with the same icons, words and order, built from one shared definition, followed by the room's own items. A test SHALL fail when a shared item differs between the two menus.

#### Scenario: Same icons
- **WHEN** a person opens the overflow menu of a board and of a poker room
- **THEN** each shared item has the same icon at its left, the same label and the same position in both

#### Scenario: Room items
- **WHEN** the moderator opens the room's menu
- **THEN** the deck and theme items come after the shared items, each with an icon

#### Scenario: A new board item
- **WHEN** a developer adds an item to the board's shared menu
- **THEN** it appears in the room menu too, or the parity test fails until it is marked board-only

### Requirement: Points are shown in workdays from the team velocity
A poker room SHALL hold a velocity in points per workday (0.1 to 50, one decimal) and an on/off switch, on by default at 1 point per workday and started from its team's value. While it is on and the deck is numeric, the results and the agreed estimate SHALL show the equivalent in workdays rounded to one decimal; a non-numeric deck SHALL NOT show it. Only the moderator SHALL change the velocity, and every participant SHALL see the same conversion.

#### Scenario: Default
- **WHEN** a new room with the Fibonacci deck reveals an agreed 5
- **THEN** the result reads 5 points and about 5 workdays at 1 point per workday

#### Scenario: A team velocity
- **WHEN** the moderator sets 1.7 points per workday and the team agrees on 8
- **THEN** every participant sees about 4.7 workdays next to the 8

#### Scenario: Off
- **WHEN** the moderator switches the velocity off
- **THEN** no workday line is shown in the results or the estimate badge

#### Scenario: T-shirt sizes
- **WHEN** the deck is T-shirt sizes
- **THEN** no workday line is shown and the velocity field says it applies to numeric decks only

#### Scenario: Not the moderator
- **WHEN** a participant without moderation rights sends a velocity change
- **THEN** every replica ignores it
