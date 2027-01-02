# accessibility Specification Delta

## ADDED Requirements

### Requirement: Lighthouse accessibility of 100
Every page audited by Lighthouse SHALL score 100 for accessibility on a phone and on a desktop, in light and in dark. The skip link SHALL have a target on every page, and headings SHALL NOT skip a level.

#### Scenario: A page loses a point
- **WHEN** an audited page scores less than 100 for accessibility
- **THEN** the Lighthouse check fails and names the audit

#### Scenario: Skip link on the library
- **WHEN** a keyboard user opens "My boards" and follows the skip link
- **THEN** the focus is on the main content of the page
