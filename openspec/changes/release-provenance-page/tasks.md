# Tasks

## 1. Build facts

- [ ] 1.1 Read version, commit, date, channel, tag and digest into `runtimeConfig.public.build` with fallbacks, and write `/build.json` at prerender; verify with a unit test of the helper and a `pnpm generate` output check
- [ ] 1.2 Pass `RB_COMMIT`, `RB_BUILT_AT`, `RB_CHANNEL`, `RB_RELEASE_TAG`, `RB_IMAGE_DIGEST` from `release.yml` and `deploy.yml` (maintainer-approved workflow edit); verify on a preview deploy that `/build.json` holds them

## 2. Page

- [ ] 2.1 Write `app/utils/build-info.ts` (release links and verify commands) with unit tests, and `pages/build.vue` from design-system components, with `build.*` i18n keys in fr and en; verify an e2e spec for a release fixture and a local build, with the CSP guard
- [ ] 2.2 Link `/build` from the footer, the security page and the profile dialog's version line; verify the links in the e2e spec

## 3. Docs

- [ ] 3.1 Point "Verify a release" in `docs/self-hosting.md` at the page, add it to the guide manifest and chapter, regenerate the guide; verify `pnpm verify` and `pnpm docs:guide`
