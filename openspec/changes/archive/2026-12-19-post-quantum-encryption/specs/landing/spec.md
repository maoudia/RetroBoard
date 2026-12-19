## ADDED Requirements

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
