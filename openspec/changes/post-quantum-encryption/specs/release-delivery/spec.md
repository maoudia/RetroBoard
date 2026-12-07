## ADDED Requirements

### Requirement: Release notes name the post-quantum change
The release that first ships a post-quantum suite, and each release that raises it, SHALL describe the change in its release notes (the Conventional Commit body and the what's-new chapter) in terms that match the claims register, name the format versions and the migration path, and say what is not yet covered.

#### Scenario: First release
- **WHEN** the release workflow publishes the version that ships group 1
- **THEN** the notes say new boards use post-quantum key establishment and 256-bit keys, older boards are unchanged, and signatures remain classical
