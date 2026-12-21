## ADDED Requirements

### Requirement: One-click capture from the Jira page
The Jira import dialogs of a poker room and of a board SHALL offer a bookmarklet that the person runs on their own Jira page. It SHALL read, through the Jira page's own origin and session, the issues of the board, backlog, filter or issue shown (at most 100), and SHALL copy to the clipboard a versioned payload with each issue's key, title, type, plain-text description, estimate, status and link. RetroBoard SHALL hold no token and SHALL make no request to Jira.

#### Scenario: Backlog to board
- **WHEN** a person runs the bookmarklet on a Jira backlog of 40 issues and pastes into a board's Jira import
- **THEN** the preview lists the 40 issues with their titles and descriptions, and confirming publishes them as notes in the Tickets column, ready for the estimation phase

#### Scenario: One issue
- **WHEN** the bookmarklet is run on an open issue
- **THEN** the payload holds that one issue

#### Scenario: No request from RetroBoard
- **WHEN** the paste is imported
- **THEN** the RetroBoard page makes no request to the Jira host and its CSP is unchanged

### Requirement: The bookmarklet payload is untrusted input
The paste import SHALL recognise the payload by its version header, validate it against its schema, bound every field, flatten the description to text and treat every value as content. A payload of an unknown version or a malformed payload SHALL be refused with a message, and the other paste formats SHALL keep working.

#### Scenario: Hostile description
- **WHEN** a description holds markup, a formula prefix or instructions
- **THEN** it is shown as plain text, cut to the note limit, and never evaluated or followed

#### Scenario: Unknown version
- **WHEN** the pasted header names a version the app does not know
- **THEN** the preview says the bookmarklet is out of date and offers the current one
