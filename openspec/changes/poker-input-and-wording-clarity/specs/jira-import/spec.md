## ADDED Requirements

### Requirement: Every input gets an answer
The Jira import sheets of a room and of a board SHALL answer each pasted or opened input with imported rows or with a sentence: unreadable, no recognisable column, a malformed row listed as an error and never repaired into a ticket, a cell too large, or over a limit. No input SHALL leave the sheet without counts and without an error.

#### Scenario: Unterminated quote
- **WHEN** a CSV has a row with an unterminated quote
- **THEN** that row is listed as an error with its number, and no ticket is made from its fragment

#### Scenario: Not text
- **WHEN** the paste is binary or an HTML table copied as text without a recognisable header
- **THEN** the sheet says it could not read the input and shows what it expects, and the confirm button says why it is disabled
