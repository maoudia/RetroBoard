# quality-reporting Specification Delta

## ADDED Requirements

### Requirement: The browser gate uses the whole runner
Each shard of the browser gate SHALL run several tests at the same time, and a test SHALL NOT depend on another test of its file unless the file says so. A check of the main branch SHALL NOT run the same unit tests twice.

#### Scenario: A long spec file
- **WHEN** one spec file holds more tests than the others
- **THEN** its tests are spread over the workers and the shards

#### Scenario: Push to main
- **WHEN** a pull request is merged
- **THEN** the unit tests with coverage run once for that commit, and the release still waits for them
