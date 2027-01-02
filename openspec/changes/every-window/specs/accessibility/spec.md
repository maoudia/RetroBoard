# accessibility Specification Delta

## ADDED Requirements

### Requirement: No polite message is lost
Two polite messages that come within a second and a half SHALL be read together, unless the second
replaces the first, like a count that moves on.

#### Scenario: A phase that opens the votes and hides the writing
- **WHEN** a change of phase produces two messages at once
- **THEN** a screen reader hears both
