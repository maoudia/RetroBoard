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

### Requirement: A clear choice between a retro and an estimation
The landing page SHALL offer one choice between a retro and an estimation above a single filled call to action that follows the choice, SHALL default to the retro so that the prerendered page is unchanged, and SHALL NOT carry a separate Scrum Poker button, navigation entry or menu line. "Try it solo" SHALL be offered for a retro only. The estimation SHALL carry the Beta mark until the owner promotes it.

#### Scenario: Default
- **WHEN** a visitor opens the landing page
- **THEN** the choice shows Retro selected, the call to action says "Start a retro" and goes to `/new`, and the page is the prerendered one

#### Scenario: Estimation
- **WHEN** the visitor chooses Estimation
- **THEN** the call to action says "Start an estimation" and goes to `/new?kind=poker`, "Try it solo" is not shown, and the choice is remembered on this device

#### Scenario: One front door
- **WHEN** the landing page, the boards menu and the library page are inspected
- **THEN** none of them has a separate Scrum Poker button or line

### Requirement: Post-quantum feature on the home page
The home page SHALL present post-quantum encryption as a key feature once the build ships it, in French and English, with a hero badge ("Post-quantum encrypted" / "Chiffrement post-quantique"), a feature section and a link to the security page. Copy SHALL come from i18n keys, respect the design tokens and the landing performance budget, and SHALL NOT appear in a build that does not ship the suite.

#### Scenario: Feature visible
- **WHEN** a visitor opens the home page of a build that ships the suite
- **THEN** the hero shows the badge, a feature section describes the protection, and both link to the security page

#### Scenario: Both languages
- **WHEN** the language is French or English
- **THEN** every sentence of the badge and the section is in that language

#### Scenario: Budget
- **WHEN** the landing page is measured
- **THEN** its Lighthouse mobile scores and its eager JavaScript stay within their budgets

#### Scenario: Not shipped, not said
- **WHEN** the build does not include the suite
- **THEN** no post-quantum sentence is rendered on the home page

#### Scenario: What the section says
- **WHEN** a visitor reads the feature section
- **THEN** it says in plain words what is protected (a recording made today cannot be opened by a future quantum computer), how (a hybrid exchange with the algorithm major browsers already use for the web, and 256-bit keys) and what stays classical for now
