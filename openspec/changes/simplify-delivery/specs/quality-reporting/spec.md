## MODIFIED Requirements

### Requirement: One aggregated test report per main commit
The system SHALL publish, for every commit on main, one Allure report that aggregates the results of the unit tests and of every end-to-end shard of the Quality run, as the front page of the GitHub Pages site. The report MUST be published even when a test job failed.

#### Scenario: Report published
- **WHEN** the Quality workflow completes on main
- **THEN** the report is the front page of the quality site with every unit test and core end-to-end test of the commit, and `/allure/` leads to it

#### Scenario: Whole suite
- **WHEN** the nightly workflow runs
- **THEN** every end-to-end spec runs once on desktop Chromium, and the layout specs run once on each other engine and device class

#### Scenario: Failing tests stay visible
- **WHEN** a test fails in a shard
- **THEN** the report lists the failure with its trace and screenshot attachments and the workflow still publishes it
