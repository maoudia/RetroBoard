# Proposal

## Why

A person who runs RetroBoard, or audits it before using it, cannot see in the product which version is served, which commit built it, when, and how to check that it is the signed release. The data exists: `release-delivery` signs the image with cosign, attests provenance and ships an SBOM; the app knows only `appVersion` (shown in bug reports by `FeedbackLinks.vue`). The maintainer wants one page with every fact about the current build.

What already works: semantic versions and automatic releases, cosign signatures, build provenance attestation and SBOM on each GitHub Release, the "Verify a release" section of `docs/self-hosting.md`, the What's new page, the security page and its claims register, `/check` for browser capabilities.

## What Changes

- A static page `/build` (fr and en, linked from the footer, the security page and the profile dialog's about line) showing: version, commit SHA (short and full), build date, channel (release, preview, self-hosted build), links to the GitHub Release, its notes, the SBOM, the provenance attestation and the image digest, and copyable `cosign verify` and `gh attestation verify` commands for that exact release.
- A machine-readable `/build.json` with the same facts, produced at build time.
- A self-hosted or local build says plainly that it is not an official release and that its signature cannot be checked from the page.

Plain limit: a web page cannot prove its own integrity. The page states the facts the build was given and how to verify them outside the browser; it does not claim the served files are verified. Verifying the static assets in the browser (for example Subresource Integrity against a signed manifest) is a separate decision, listed as an alternative.

Out of scope: fetching anything from GitHub at runtime (the page holds links only, no new origin in the CSP), signing the static site's files, changes to the release workflow beyond passing the facts the build needs.

## Capabilities

### New Capabilities

- `build-provenance`: a page and a JSON file that state what was built, from what, and how to verify it.

### Modified Capabilities

None.

## Impact

- `apps/web/nuxt.config.ts` (runtime config fed by build env), `apps/web/app/pages/build.vue`, `packages/i18n` (`build` context), the footer, `docs/self-hosting.md`, the user guide.
- `release.yml` and `deploy.yml` must pass `RB_COMMIT`, `RB_BUILT_AT`, `RB_RELEASE_TAG` and the image digest to the build: a maintainer-approved workflow edit.
- No bounded context of the board; no relay traffic; a few hundred bytes of static page.
