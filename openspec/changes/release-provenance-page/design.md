# Design

## Facts and where they come from

| Fact | Source at build time | Fallback |
|---|---|---|
| version | root `package.json` (already `appVersion`) | none needed |
| commit | `RB_COMMIT`, else `git rev-parse HEAD` | `unknown` |
| built at | `RB_BUILT_AT` (ISO 8601, set by CI; `SOURCE_DATE_EPOCH` when reproducible) | `unknown` |
| channel | `RB_CHANNEL` = `release`, `preview`, `local` | `local` |
| release tag, image digest | `RB_RELEASE_TAG`, `RB_IMAGE_DIGEST` from `release.yml` | absent, links hidden |

`apps/web/nuxt.config.ts` reads them once into `runtimeConfig.public.build`. A prerender hook writes `/build.json` from the same object, so the page and the file never disagree.

## Page

`apps/web/app/pages/build.vue`, prerendered, no network call. Sections: identity (version, commit, date, channel), artefacts (links to the Release, notes, SBOM, attestation, image), verify (copy buttons with the exact `cosign verify ghcr.io/maoudia/retroboard@<digest> --certificate-identity-regexp ... --certificate-oidc-issuer https://token.actions.githubusercontent.com` and `gh attestation verify oci://...@<digest> -R maoudia/RetroBoard`), and a notice for `local`/`preview` channels. Built from the existing page layout and design-system components.

## Where types live

App only (`apps/web`): a pure helper `app/utils/build-info.ts` (link and command builders, unit-tested). No domain or application change.

## Security and privacy

The page reveals nothing secret: the same facts are public on GitHub. No request leaves the page; links open on github.com in a new tab, so the CSP is unchanged. The relay observes nothing.

## Alternatives

- Fetch the latest release from the GitHub API to show "update available": adds a third-party origin to `connect-src`; rejected (needs an ADR).
- Subresource Integrity checked against a cosign-signed asset manifest: real in-browser integrity, but a service worker or loader must check it before the app runs; a later change with its own ADR.
