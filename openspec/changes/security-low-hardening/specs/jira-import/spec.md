## ADDED Requirements

### Requirement: The story link shows its host
When the key of the story on the poker table links to a Jira site, the host of that site SHALL be shown beside the key.

#### Scenario: Linked key
- **WHEN** the room has the site `https://acme.atlassian.net` and the story has the key ABC-1
- **THEN** the key is a link and `(acme.atlassian.net)` is shown next to it
