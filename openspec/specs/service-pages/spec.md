# service-pages Specification

## Purpose
Gives every failure a clear page (not found, error, browser unsupported, offline or unavailable) that explains what happened and what to do next, in fr and en.

## Requirements

### Requirement: Not found page
The system SHALL answer an unknown path with a branded page and the HTTP status 404, offering links to create a board and to the landing page, and suggesting the closest known page when the path looks like a typo.

#### Scenario: Typo in the URL
- **WHEN** a visitor opens /nwe
- **THEN** the response status is 404 and the page suggests "/new"

### Requirement: Error page
The system SHALL replace unexpected client errors with a branded page offering to reload and showing a short error id, without technical details or board data.

#### Scenario: Unexpected error
- **WHEN** a component throws while rendering the board
- **THEN** the visitor sees "Something went wrong", a Reload button and an error id

### Requirement: Unavailable states
The system SHALL show a dedicated page when the network is offline, when the browser lacks a required capability, when a board link is invalid, retired or closed, and when the service is under maintenance or rate-limiting the visitor, each saying what happened and what to do next.

#### Scenario: Offline with a local copy
- **WHEN** a participant opens the site without network and has a recent board stored locally
- **THEN** the offline page lists that board and opens it read-only

#### Scenario: Maintenance
- **WHEN** the owner sets MAINTENANCE=1 on the Worker
- **THEN** pages answer 503 with Retry-After and the maintenance page, while /healthz still answers

#### Scenario: Too many requests
- **WHEN** the edge or the relay limits a visitor
- **THEN** the visitor sees a page with a retry countdown instead of a blank connection error

### Requirement: Correct status for every client
The Worker SHALL return the branded HTML page to browser navigations and a short text body to other clients, with the same status code in both cases.

#### Scenario: Script calls a wrong URL
- **WHEN** a script requests /api/unknown without accepting HTML
- **THEN** the response is 404 with a plain-text body

### Requirement: Accessible and localised
Every service page SHALL be available in French and English, readable from 360 px phones to TVs, in light and dark, and SHALL pass the accessibility audit.

#### Scenario: English visitor
- **WHEN** an English browser opens an unknown path
- **THEN** the 404 page is in English and passes axe

### Requirement: Security page
The site SHALL serve a security page at `/security/` and `/en/security/`, prerendered, linked from the footer, the home page feature section and the encryption explanation, accessible and localised like the other service pages, that carries the content required by "Security page and claims register" and lists the algorithms and key sizes of each suite.

#### Scenario: Reachable
- **WHEN** a visitor follows the footer link
- **THEN** the page opens in the visitor's language with no CSP violation and no console error

#### Scenario: Accessible
- **WHEN** the page is checked with the accessibility suite
- **THEN** it has no violation and its headings, table and links work with a keyboard
