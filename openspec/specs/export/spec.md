# export Specification

## Purpose
Taking the retro content out of the board in common formats.

## Requirements

### Requirement: File exports
The system SHALL export the board as Markdown, CSV and JSON, and SHALL copy Markdown to the clipboard.

#### Scenario: CSV formula injection
- **WHEN** a note starts with "=", "+", "-" or "@"
- **THEN** the CSV cell is neutralised so spreadsheets do not run it as a formula

### Requirement: Simple export
In simple mode the export dialog SHALL offer the report, a Markdown copy and download, and the actions CSV; the destination hub, the actions-only variants and the board file SHALL appear in advanced mode.

#### Scenario: Simple export
- **WHEN** Alice opens export in simple mode
- **THEN** she sees the report, Copy as Markdown, Download Markdown and Download actions, and an "Advanced" switch for the other destinations

### Requirement: Destination-oriented export panel
The system SHALL present exports grouped by destination (Files, Jira, Confluence, Google, Slack, Agents, Retro report, Git repository, Backup) with a file-type icon, a one-line description and, before anything is saved, a preview. In simple mode only Files and the retro report are offered.

#### Scenario: Non-technical user
- **WHEN** a participant opens Export
- **THEN** they see destinations with icons and can export to Confluence without knowing what Markdown is

#### Scenario: A passphrase on a file
- **WHEN** a person gives a passphrase of at least 12 characters and saves a file
- **THEN** the file is saved encrypted and opens again under "My data" with that passphrase, and a shorter passphrase saves nothing

### Requirement: Actions only
Every export destination SHALL offer an "actions only" variant containing actions with owner, status and due date.

#### Scenario: Jira CSV of actions
- **WHEN** the facilitator exports actions only for Jira
- **THEN** a CSV file is downloaded with one row per action and columns Summary, Assignee, Status, Due date, Description

### Requirement: Rich clipboard
The system SHALL copy exports for Confluence and Google Docs as rich HTML with a plain-text fallback, so pasting keeps headings, lists and tables.

#### Scenario: Paste in Google Docs
- **WHEN** a participant copies "Google Docs" and pastes in a document
- **THEN** headings, lists and the actions table keep their structure

### Requirement: Slack delivery
The system SHALL copy a Slack-formatted summary and SHALL optionally post it to an incoming webhook URL entered by the user, without storing that URL beyond the user's device.

#### Scenario: Webhook not stored
- **WHEN** a facilitator posts to a webhook
- **THEN** the URL is kept only in that device's settings and never sent to the relay

#### Scenario: Only a Slack webhook, only on a click
- **WHEN** the entered URL is not an `https://hooks.slack.com/services/...` URL
- **THEN** it is refused and nothing is posted; a valid URL is posted to only when the participant presses "Post to Slack", as a `text/plain` request so that no CORS preflight is needed

#### Scenario: Not in a settings file
- **WHEN** the personal settings are exported to a file or imported from one
- **THEN** the webhook URL is neither written nor read

### Requirement: Printable report
The HTML report SHALL carry a print stylesheet so that printing it to PDF produces A4 pages that contain the actions table.

#### Scenario: PDF of the report
- **WHEN** the downloaded report is printed to PDF
- **THEN** the PDF pages are A4 and contain the report text and the actions table

### Requirement: Documented JSON schema
The JSON export SHALL follow a versioned, published JSON Schema so agents and scripts can consume it.

#### Scenario: Schema validation
- **WHEN** CI validates an exported board against the published schema
- **THEN** validation passes

### Requirement: File preview before saving
The system SHALL show the exact file about to be saved, rendered for its format, with its name and size, before the participant saves it.

#### Scenario: CSV for Jira
- **WHEN** a participant chooses the Jira CSV of actions
- **THEN** a table shows the rows and columns of the file with its name and size, and "Save" downloads that same file

#### Scenario: Sandboxed preview
- **WHEN** the file is HTML (the report) or Markdown
- **THEN** it is shown in a frame without script or same-origin access, under the same Content-Security-Policy as the page, and the report keeps its own stylesheet

### Requirement: RAG-friendly export
The system SHALL export a board as JSON Lines with one self-describing chunk per idea, cluster and action, and as Markdown with front matter per section, so a retrieval pipeline can index it without post-processing.

#### Scenario: Index a retro
- **WHEN** a facilitator exports a board in the RAG format
- **THEN** every line is a valid JSON object with an id, a type, the column, the vote count and the text, and clusters link to their ideas

### Requirement: Three doors for data leaving the app
Data SHALL leave the app through three places only, each with one meaning: the Export dialog for the board in front of the person (files, copies, destinations, the report, actions only, the board file), "My data" in Profile for what belongs to the person and is not a board (settings, teams, the library, the sealed vault file), and the Share dialog for people and links only. The recovery key of the vault SHALL stay with sync and SHALL NOT appear in an export list.

#### Scenario: Exporting the board
- **WHEN** a person wants a Markdown file, the retro report or only the actions of the board
- **THEN** they find all of them in the one Export dialog, the report as one of its destinations

#### Scenario: Taking my settings and teams
- **WHEN** a person wants their settings or a team file
- **THEN** they find them in Profile under "My data", and not in the board's Export or Share dialogs

#### Scenario: Old entry point
- **WHEN** a person uses an entry point that moved
- **THEN** it leads to the new place with a short message for one release, then it is removed

### Requirement: One save path
Every file save and every copy to the clipboard SHALL go through one shared action and one icon set, so names (`<board>-<date>.<ext>`), icons, previews, encrypted or plain choice, success and error messages and keyboard behaviour are the same everywhere. A guard test SHALL fail when a component saves a file outside that action.

#### Scenario: Same file name everywhere
- **WHEN** a person exports the same board as CSV from the Export dialog on two days
- **THEN** the files are named `<board>-<date>.csv` with each day's date

#### Scenario: A new feature
- **WHEN** a developer adds a component that calls the file-save port directly
- **THEN** the guard test fails and names the shared action to use

### Requirement: Repository and backup exports
The export panel SHALL offer a repository export (Markdown or JSON, optionally encrypted, with a git snippet) and a backup export to a user-chosen file location.

#### Scenario: Encrypted repository file
- **WHEN** a user exports to Repository with a passphrase
- **THEN** the file content is encrypted and the snippet shows how to commit it

### Requirement: SQLite export
The product SHALL export a board as a SQLite database file built in the browser.

#### Scenario: Open in SQLite
- **WHEN** a user exports SQLite and opens the file
- **THEN** it contains tables for columns, notes, votes and actions

### Requirement: Settings export
The product SHALL export and import the user's settings as a JSON file, optionally encrypted.

#### Scenario: Move to a new browser
- **WHEN** a user imports her exported settings in a new browser
- **THEN** her preferences are restored

### Requirement: Estimates in the board's export and report
The export dialog SHALL include the estimates of a board that has an estimation in Markdown, JSON, CSV and the report, SHALL offer an "Estimates only" filter on every destination, and SHALL NOT export what each person played unless the person turns on "Include who voted what" for that export.

#### Scenario: Markdown
- **WHEN** a facilitator exports a board with three decided tickets as Markdown
- **THEN** the file has a table with one row per ticket with its key, title, estimate, rounds and verdict, and lists the parked and split tickets

#### Scenario: Estimates only
- **WHEN** the person turns on "Estimates only"
- **THEN** every format contains only the decided tickets

#### Scenario: No cards by person
- **WHEN** a board is exported with the default options
- **THEN** no file contains a participant's name next to a card

#### Scenario: The report
- **WHEN** the report of a board with an estimation is opened
- **THEN** it has an Estimation section and can be saved as an encrypted file

#### Scenario: JSON
- **WHEN** a board with an estimation is exported as JSON
- **THEN** the file has an `estimation` section with the queue, the estimates, the flags and the rounds with their verdicts, and no card by person

#### Scenario: CSV
- **WHEN** the board is exported as CSV
- **THEN** each ticket row has an estimate column

### Requirement: A CSV that goes back into Jira's import
The export dialog SHALL offer "Estimates for Jira": a CSV with the columns Issue key, Summary and the estimate field (Story Points by default, the name asked once), one row per decided ticket with the key read from the start of the note, notes without a key left out with a count. The file SHALL re-import through the parsers of `jira-estimation-import` unchanged and no network call SHALL be made to Jira.

#### Scenario: A round trip
- **WHEN** a board of five imported tickets with decided estimates is exported for Jira and the file is read by the importer's parsers
- **THEN** it yields the same five keys and estimates

#### Scenario: No key
- **WHEN** two decided tickets have no Jira key
- **THEN** the file leaves them out and the dialog says "2 tickets have no Jira key"

#### Scenario: A T-shirt deck
- **WHEN** the deck is T-shirt sizes
- **THEN** the file writes the labels and the dialog says that Jira's Story Points expects numbers

#### Scenario: A formula
- **WHEN** a ticket's text starts with "="
- **THEN** its summary cell is neutralised so a spreadsheet does not run it

### Requirement: A poker session exports through the export hub
A poker room SHALL offer the same export door as a board, with the same save path, file names, icons and messages. The session SHALL export as Markdown, CSV, JSON, a copied text card, the hub's destinations (Jira, Confluence, Google, Slack, agents) and an estimation report, with "Estimates only" in place of "actions only". The CSV SHALL be in a layout that Jira's CSV import accepts: issue key, summary and estimate field, with rounds and consensus.

#### Scenario: Markdown
- **WHEN** a moderator exports a session of three decided stories as Markdown
- **THEN** the file has the title, the date, the deck, one section per story with its estimate, the rounds it took and the verdict in words, and the total, named `<name>-<date>.md`

#### Scenario: CSV for Jira
- **WHEN** the moderator exports the CSV and the stories carry Jira keys
- **THEN** each row has the key, the summary and the estimate under the chosen field name (Story Points by default), and the file re-imports through the parsers of `jira-estimation-import` unchanged

#### Scenario: Stories without a key
- **WHEN** a story has no Jira key
- **THEN** its row is kept with an empty key and the dialog says how many rows have none

#### Scenario: Estimates only
- **WHEN** the person turns on "Estimates only"
- **THEN** every format contains only the decided stories

#### Scenario: Slack
- **WHEN** the person has set their own Slack incoming webhook and sends the session
- **THEN** a formatted message goes to that webhook and to no other origin

### Requirement: Cards by person are not exported by default
An export of a poker session SHALL NOT contain what each person played unless the person turns on "Include who voted what" for that export. The default SHALL be the room's decision: the estimate, the rounds it took and the verdict.

#### Scenario: Default export
- **WHEN** a session is exported with the default options
- **THEN** no file contains a participant's name next to a card, and the participation shown is a count

#### Scenario: Explicit
- **WHEN** the person turns on "Include who voted what" and exports
- **THEN** each round lists the cards by participant, and the switch is off again for the next export

### Requirement: An estimation report
The report dialog SHALL offer an estimation report in the shell of the retro report, as a self-contained HTML file and in its encrypted variant, with the estimates table, the rounds to consensus, the verdicts, the stories parked or to split, and the participation as a count.

#### Scenario: The report
- **WHEN** a moderator opens the report of a finished session
- **THEN** it shows the estimates table, the trend of rounds to consensus, the stories that were parked or to split, and the number of participants, and it can be saved as an encrypted file
