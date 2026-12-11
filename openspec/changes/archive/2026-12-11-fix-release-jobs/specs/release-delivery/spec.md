## ADDED Requirements

### Requirement: No fixable high vulnerability is published
The release SHALL scan each container image before pushing it and SHALL NOT push an image with a critical or high vulnerability that has a fixed version.

#### Scenario: Base image behind the distribution
- **WHEN** the pinned base image ships a package with a fixed high vulnerability
- **THEN** the release does not push the image until the base digest or the image's upgrade step carries the fixed version

## MODIFIED Requirements

### Requirement: Signed release assets
Every GitHub Release SHALL carry the static build as an archive, its SPDX SBOM, keyless signatures of both and the build provenance, so that anyone can verify what they download.

#### Scenario: Release assets
- **WHEN** a release is published
- **THEN** it lists `retroboard-<version>-static.tar.gz`, its SBOM, and for each a `.sigstore.json` signature bundle and the detached `.sig` read from that bundle

#### Scenario: Verification
- **WHEN** a user runs the documented `cosign verify-blob` command on the archive
- **THEN** it succeeds and names the Release workflow of this repository as signer

#### Scenario: Unsigned build
- **WHEN** signing or provenance fails
- **THEN** the release job fails and no unsigned asset is attached
