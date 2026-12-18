# landing Specification

## Purpose
Defines what the public landing page must communicate and how fast it must be served.

## Requirements

### Requirement: Landing performance budget
The landing page SHALL be served with its content prerendered in the HTML (hero, sections, footer), so that the first paint and the largest contentful paint do not wait for any script, SHALL carry no inline style attribute (strict CSP) and no store state in its payload, and SHALL reach a Lighthouse performance score of at least 95 and an accessibility score of 100 on the mobile profile (`pnpm lighthouse`).

#### Scenario: First paint without scripts
- **WHEN** a visitor requests the landing page
- **THEN** the HTML answer already contains the hero title and subtitle, and the page is readable before any script runs

#### Scenario: Lighthouse mobile
- **WHEN** `pnpm lighthouse` audits the landing on the mobile profile
- **THEN** the performance score is at least 95 and the accessibility score is 100, in light and in dark

#### Scenario: Visitor language
- **WHEN** a visitor whose browser prefers English opens the prerendered French landing
- **THEN** the page switches to English as soon as the script has settled, on the same markup, and no local setting is replaced by the build-time snapshot

### Requirement: HTML product video
The landing page SHALL show a product walkthrough built from HTML and CSS animations of the real interface (create, share, write, group, vote, podium, actions), with captions in the page language, a pause control and a static storyboard when reduced motion is preferred.

#### Scenario: Reduced motion
- **WHEN** a visitor prefers reduced motion
- **THEN** the walkthrough is shown as a static sequence of captioned frames

### Requirement: Open code statement
The landing page SHALL state that RetroBoard is built in public and source available under the PolyForm Noncommercial License 1.0.0 (not open source), that anyone may self-host it for noncommercial use, and that commercial rights are reserved to the author, and SHALL link to the repository and the license.

#### Scenario: Visitor checks the license
- **WHEN** a visitor clicks the license link
- **THEN** the repository's LICENSE file opens
