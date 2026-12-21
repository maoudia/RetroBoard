## MODIFIED Requirements

### Requirement: One aggregated test report per main commit
The system SHALL publish, for every commit on main, one Allure report that aggregates the results of the unit tests and of every end-to-end shard, under `/allure/` on the GitHub Pages site and linked from the portal front page. The report MUST be published even when a test job failed.

#### Scenario: Report published
- **WHEN** the Quality workflow completes on main
- **THEN** the report under `/allure/` holds every unit and end-to-end test of the commit and the portal's Allure card links to it

#### Scenario: Whole suite
- **WHEN** the Quality workflow completes on main
- **THEN** the report lists the core e2e specs and every other e2e spec once, the second group not gating the run

#### Scenario: Failing tests stay visible
- **WHEN** a test fails in a shard
- **THEN** the report lists the failure with its trace and screenshot attachments and the workflow still publishes it

## ADDED Requirements

### Requirement: A portal of every automated report
The front page of the GitHub Pages site SHALL be a portal built from a manifest kept in the repository, with one card per report (tests, coverage, mutation, Lighthouse, bundle budget, visual regression, security, factory, documentation) showing its status, date, commit and link. A report not produced by the run SHALL be shown as missing with the date of its last publication, never as passing.

#### Scenario: Open the site
- **WHEN** a person opens the site root
- **THEN** the portal lists every report of the manifest with its status and a working link

#### Scenario: Report missing
- **WHEN** the Lighthouse artefact was not produced
- **THEN** the Lighthouse card says it was not produced by this run and shows the date of the last one

### Requirement: The portal stays within GitHub Pages
The portal and its reports SHALL be static files on GitHub Pages, with no script on the portal page, no analytics and no third-party origin; only history files of at most 50 publications SHALL be carried from one run to the next, and the publish job SHALL fail when the site exceeds its size budget.

#### Scenario: Size budget
- **WHEN** the built site is over its size budget
- **THEN** the publish job fails and names the largest sections
