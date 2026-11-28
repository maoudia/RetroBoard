# Tasks

## 1. Pinned build inputs

- [x] 1.1 `docker/runtime/package.json` and `package-lock.json` for Wrangler, a unit test that the version equals `wrangler.version`, Dockerfile `npm ci --omit=dev --ignore-scripts` and digests on both `FROM` lines; Dependabot `docker` and the second `npm` directory; `pnpm verify` and `actionlint` green; the image job and Trivy in CI are an owner check (`docs/owner-checks.md`, R3). Also `docker/relay` (ws) and `docker/tools` (corepack), so no `npm install <package>` is left

## 2. Review that counts

- [x] 2.1 `Agent review` workflow: approve or request changes from the spec gate, code-scanning alerts, scanner comments and author check; enable "Allow GitHub Actions to create and approve pull requests"; in `.github/workflows/agent-review-gate.yml` (a separate workflow on `pull_request_target`, so a pull request cannot change the rules it is judged by); the live verification is an owner check
- [x] 2.2 Ruleset: one required approval, code-owner review, no bypass actors; update `docs/runbooks/repo-settings.md`; the ruleset itself is applied by the maintainer after the workflow is on `main`, and the release pull request (opened by the bot, which cannot approve it) is approved by the maintainer or by `RELEASE_APPROVER_TOKEN` in `release.yml`; checks moved to `docs/owner-checks.md`
- [x] 2.3 Skill and AGENTS.md: the review gate and what it does not replace

## 3. Signed releases

- [x] 3.1 Release workflow: static archive, SBOM, `cosign sign-blob --bundle`, provenance, `gh release upload`; `docs/self-hosting.md` verification command; job `assets` of `release.yml`; verifying on the next release is an owner check

## 4. Badge and score

- [x] 4.1 `docs/security/best-practices.md` criteria checklist; the owner registers on bestpractices.dev and the README badge follows, both moved to `docs/owner-checks.md`: the licence (PolyForm Noncommercial) blocks the `floss_license` criterion
- [x] 4.2 `scorecard.yml` `checks: read`; re-read the score on the new head; `docs/quality.md` records the checks we cannot move and who moves the others; the score on the new head is written after the first run (`docs/owner-checks.md`)
