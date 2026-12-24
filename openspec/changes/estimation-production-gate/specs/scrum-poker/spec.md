## ADDED Requirements

### Requirement: Production readiness is checked, not felt
The repository SHALL hold the written exit criteria of the estimation feature (`docs/estimation-readiness.md`) and a command (`pnpm estimation:check`) that reports each criterion as pass, fail or manual. The Beta mark SHALL be lifted only by a pull request that cites a green check, the nightly streak and the signed manual criteria.

#### Scenario: A criterion fails
- **WHEN** a change makes a sealed card readable by a non-opener before the reveal
- **THEN** the sealed-vote test fails and the check reports criterion 2 as failed

#### Scenario: The mark comes off
- **WHEN** criteria 1 to 11 are green for seven nightly runs and 12 to 14 are signed
- **THEN** one pull request removes the Beta mark from the room, the landing, the library and the guide, and a new ADR records it

### Requirement: Twenty people are a test
A room of 20 voters and 2 observers SHALL be played end to end in the end-to-end suite on every build, with a time budget for the reveal to reach the last peer.

#### Scenario: Budget
- **WHEN** 20 voters play at once and the moderator reveals
- **THEN** the last peer shows the results within 2 seconds
