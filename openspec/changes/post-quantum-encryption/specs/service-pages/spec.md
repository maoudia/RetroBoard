## ADDED Requirements

### Requirement: Security page
The site SHALL serve a security page at `/security/` and `/en/security/`, prerendered, linked from the footer, the home page feature section and the encryption explanation, accessible and localised like the other service pages, that carries the content required by "Security page and claims register" and lists the algorithms and key sizes of each suite.

#### Scenario: Reachable
- **WHEN** a visitor follows the footer link
- **THEN** the page opens in the visitor's language with no CSP violation and no console error

#### Scenario: Accessible
- **WHEN** the page is checked with the accessibility suite
- **THEN** it has no violation and its headings, table and links work with a keyboard
