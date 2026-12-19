# release-delivery Specification

## Purpose
Releases are automatic: Conventional Commits drive the version, the changelog and the GitHub Release, and the container image is published for each release, only from a green main.

## Requirements

### Requirement: Conventional Commits
Every commit that reaches the main branch SHALL have a Conventional Commits header, and every pull request title SHALL follow the same format.

#### Scenario: Invalid message
- **WHEN** a commit message does not match `type(scope): subject` with an allowed type
- **THEN** the local hook refuses it and the check on the push or pull request fails

### Requirement: Semantic version from commits
The product version SHALL follow Semantic Versioning and SHALL be computed from the commits since the last release.

#### Scenario: Feature
- **WHEN** the commits since the last release contain a `feat` and no breaking change
- **THEN** the next version increases the minor number

#### Scenario: Fix only
- **WHEN** the commits contain only `fix` or `perf` changes
- **THEN** the next version increases the patch number

#### Scenario: Breaking change
- **WHEN** a commit has `!` after the type or a `BREAKING CHANGE` footer
- **THEN** the next version increases the major number

### Requirement: Automatic release on a green main
A release SHALL be created without a manual step once the required checks of the main commit succeeded, and SHALL NOT be created while they fail or are missing.

#### Scenario: Green main
- **WHEN** `Checks` and `Quality` succeeded on the head commit and there are releasable commits
- **THEN** the release pull request is merged, `CHANGELOG.md` is updated, the tag `vX.Y.Z` and a GitHub Release with the changelog section are created

#### Scenario: Red main
- **WHEN** one of the required runs failed or has not finished
- **THEN** no release is created

### Requirement: Container image per release
Each release SHALL publish a multi-architecture container image to GitHub Container Registry, tagged with the exact version, the minor, the major and `latest`.

#### Scenario: Pull the image
- **WHEN** release 1.3.0 is published
- **THEN** `ghcr.io/maoudia/retroboard:1.3.0` exists for linux/amd64 and linux/arm64 and serves the application on port 8787

#### Scenario: No board data
- **WHEN** the container runs
- **THEN** it keeps no board data on disk or in a database (memory only, as the hosted relay)

### Requirement: The image is run before it is published
The container image SHALL be started and pass the smoke test (`scripts/smoke.mjs` against the running container) before the release publishes it, and a pull request that changes the image inputs SHALL run the same check.

#### Scenario: Image that does not start
- **WHEN** the image built for a release does not answer `/healthz` or fails the smoke test
- **THEN** the release does not push it to the registry

#### Scenario: Pull request touching the image
- **WHEN** a pull request changes the `Dockerfile`, `deploy/`, `apps/relay/` or `apps/web/`
- **THEN** the `Container` workflow builds the image, runs it and smoke tests it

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

### Requirement: No fixable high vulnerability is published
The release SHALL scan each container image before pushing it and SHALL NOT push an image with a critical or high vulnerability that has a fixed version.

#### Scenario: Base image behind the distribution
- **WHEN** the pinned base image ships a package with a fixed high vulnerability
- **THEN** the release does not push the image until the base digest or the image's upgrade step carries the fixed version

### Requirement: Release notes name the post-quantum change
The release that first ships a post-quantum suite, and each release that raises it, SHALL describe the change in its release notes (the Conventional Commit body and the what's-new chapter) in terms that match the claims register, name the format versions and the migration path, and say what is not yet covered.

#### Scenario: First release
- **WHEN** the release workflow publishes the version that ships group 1
- **THEN** the notes say new boards use post-quantum key establishment and 256-bit keys, older boards are unchanged, and signatures remain classical
