## ADDED Requirements

### Requirement: Results are grouped by product area
Every result in the Allure report SHALL carry an epic, a feature and the OpenSpec capability it covers, derived from one area map kept in the repository, and a tag for its kind (unit, e2e core, e2e rest, mutation, a11y, visual). A label set by the test itself SHALL NOT be overwritten. A result that matches no area SHALL be grouped under `Unmapped` and a repository check SHALL fail while `Unmapped` is not empty.

#### Scenario: Read by area
- **WHEN** a person opens the report's behaviours view
- **THEN** the results are grouped by epic and feature (for example Board > Voting) across unit, e2e and mutation results

#### Scenario: New test in a mapped folder
- **WHEN** a test file is added under a folder the area map covers
- **THEN** its results carry that area without any label written in the test

#### Scenario: Unmapped test
- **WHEN** a test file matches no entry of the area map
- **THEN** the repository check names the file and fails

### Requirement: Failures are categorised
The report SHALL sort failed and broken results into the categories product defect, flaky, infrastructure, surviving mutant and known issue, using rules kept in the repository.

#### Scenario: Runner crash
- **WHEN** an e2e result fails with a browser crash message
- **THEN** it is listed under infrastructure, not under product defect

#### Scenario: Surviving mutant
- **WHEN** a mutant survives in the mutation run
- **THEN** its result is listed under surviving mutant

### Requirement: Each area shows its numbers
The report SHALL show, per area, the number of tests by kind, the pass rate, the line coverage and the mutation score when the area has a mutated package, and SHALL list the kinds of test an area expects but lacks. The list SHALL be informative until the maintainer sets per-area floors.

#### Scenario: Missing kind
- **WHEN** an area expects unit and e2e tests and has no e2e test
- **THEN** the summary names the area and the missing kind
