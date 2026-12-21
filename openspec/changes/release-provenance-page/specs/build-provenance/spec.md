## ADDED Requirements

### Requirement: One page states what was built
The site SHALL serve a page `/build` in French and English that shows the version, the commit, the build date and the channel (release, preview or local) of the build being served, links to the GitHub Release, its notes, its SBOM, its provenance attestation and its container image when the build is a release, and SHALL be reachable from the footer and the security page.

#### Scenario: Official release
- **WHEN** a person opens `/build` on a site built by the release workflow
- **THEN** the page shows the release version, the full commit SHA, the build date and working links to that release's notes, SBOM and attestation

#### Scenario: Local build
- **WHEN** the site was built without release facts
- **THEN** the page shows the channel local, hides the release links and says the build is not an official release

### Requirement: The page tells how to verify the release
For a release build the page SHALL offer copyable `cosign verify` and `gh attestation verify` commands for the exact image digest of that release, and SHALL say that verification happens outside the browser.

#### Scenario: Copy the command
- **WHEN** a person copies the cosign command
- **THEN** the clipboard holds the command with the release's image digest and the repository's signing identity

### Requirement: Machine-readable build facts
The site SHALL serve `/build.json` with the same facts as the page, produced from the same build values.

#### Scenario: Same facts
- **WHEN** `/build.json` and `/build` are read from one build
- **THEN** version, commit, date and channel are identical

### Requirement: No request to fetch provenance
The page SHALL make no network request and SHALL NOT add an origin to the content security policy; every external fact is a link.

#### Scenario: Strict CSP
- **WHEN** `/build` is opened with the network panel recording
- **THEN** no request leaves the site's origin and the console shows no CSP violation
