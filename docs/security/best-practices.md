# OpenSSF Best Practices ("passing") checklist

The criteria of the OpenSSF Best Practices badge at the "passing" level (https://www.bestpractices.dev/criteria/0), each mapped to
the file or workflow that satisfies it (change `scorecard-hardening`, requirement "Best Practices badge"). The project is registered
by its owner on bestpractices.dev; this page is the answer sheet. Criteria are quoted by their short name; "n/a" is a legitimate
answer when the site allows it. Keep the page in step with the repository: a criterion whose evidence moved is a regression.

Status on 2026-11-29: every criterion has evidence **except the licence one**, see the first section.

## Blocker: the licence

| Criterion | Evidence | Status |
|---|---|---|
| `floss_license` (MUST): released under a FLOSS licence | `LICENSE` is PolyForm Noncommercial 1.0.0. It forbids commercial use, so it is source-available, not FLOSS (not OSI-approved, not DFSG-free) | **Not met** |
| `floss_license_osi` (SUGGESTED) | same | Not met |
| `license_location` (MUST): the licence is in a standard place | `LICENSE` at the root | Met |

The badge cannot be earned while the licence stays as it is. Changing the licence was declared out of scope of `scorecard-hardening`,
so this is the owner's decision (`docs/owner-checks.md`): keep the licence and the badge stays out of the README, or relicense. Everything
below is done either way, so the answers are ready the day the licence question is settled.

## Basics

| Criterion | Evidence |
|---|---|
| `description_good`, `interact`, `contribution` | `README.md` (what it is, how to try it), `CONTRIBUTING.md` (how to contribute, the CLA), the issue forms in `.github/ISSUE_TEMPLATE/` and the pull request template |
| `contribution_requirements` | `CONTRIBUTING.md`, `AGENTS.md` ("Hard rules", "Definition of done"), Conventional Commits and the spec gate enforced in CI |
| `floss_license*`, `license_location` | see the blocker above |
| `documentation_basics`, `documentation_interface` | `docs/` (`user-guide/`, `architecture.md`, `self-hosting.md`, `design-system.md`), the protocol in `openspec/specs/` |
| `sites_https` | `https://retroboard.maoudia.com` and GitHub, both HTTPS only; the Worker adds HSTS (`apps/relay/src/core/headers.ts`) |
| `discussion` | GitHub issues and discussions (`.github/ISSUE_TEMPLATE/config.yml`), searchable, URL-addressable, no proprietary client needed |
| `english` | all repository documentation and issue templates are in English (the user guide also has `fr/`) |
| `maintained` | active commits, automatic releases (`CHANGELOG.md`, `release.yml`) |

## Change control

| Criterion | Evidence |
|---|---|
| `repo_public`, `repo_track`, `repo_interim`, `repo_distributed` | public GitHub repository, git history, every change is a branch and a pull request |
| `version_unique`, `version_semver`, `version_tags` | release-please: SemVer from Conventional Commits, a tag `vX.Y.Z` per release (ADR-0025) |
| `release_notes`, `release_notes_vulns` | `CHANGELOG.md` and the GitHub Release notes, generated from the commits; a fix for a known vulnerability is a `fix(security)` commit that names the advisory |

## Reporting

| Criterion | Evidence |
|---|---|
| `report_tracker` | GitHub issues |
| `report_process`, `report_responses`, `enhancement_responses`, `report_archive` | issue forms, the triage workflow (`agent-triage.yml`), the public issue history |
| `vulnerability_report_process`, `vulnerability_report_private`, `vulnerability_report_response` | `SECURITY.md`: private advisories, acknowledgement within 5 working days (private vulnerability reporting is on, `docs/runbooks/repo-settings.md`) |

## Quality

| Criterion | Evidence |
|---|---|
| `build`, `build_common_tools`, `build_floss_tools` | `pnpm install && pnpm generate` (`docs/DEVELOPMENT.md`), pnpm, Nuxt, Vite: all FLOSS |
| `test`, `test_invocation`, `test_most`, `test_continuous_integration` | `pnpm test` (Vitest), `pnpm e2e` (Playwright), run by `checks.yml`, `e2e.yml`, `quality.yml` on every pull request and commit |
| `test_policy`, `tests_are_added`, `tests_documented_added` | `AGENTS.md` "Definition of done": tests in the same group as the feature; the coverage ratchets (`vitest.config.ts`, 100 per cent) and the mutation run on changed files fail a pull request without tests |
| `warnings`, `warnings_fixed`, `warnings_strict` | ESLint and `vue-tsc` strict, `actionlint`, `zizmor`, knip, jscpd, all in `pnpm verify` and CI; a warning fails the run |

## Security

| Criterion | Evidence |
|---|---|
| `know_secure_design`, `know_common_errors` | `docs/architecture.md`, ADR-0030 (supply chain), the end-to-end encryption design (`packages/crypto`), `AGENTS.md` "Hard rules" |
| `crypto_published`, `crypto_call`, `crypto_floss`, `crypto_keylength`, `crypto_working`, `crypto_weaknesses`, `crypto_pfs`, `crypto_password_storage`, `crypto_random` | WebCrypto only (no home-made primitive): AES-GCM, HKDF, Argon2 and PBKDF2 (600,000 iterations) key derivation, `crypto.getRandomValues`; the relay never sees plaintext or keys (ADR-0004, ADR-0039, `packages/crypto/test`) |
| `delivery_mitm`, `delivery_unsigned` | the site and the image are served and pulled over HTTPS; each release carries cosign signatures, provenance and an SBOM (`release.yml`, `docs/self-hosting.md`, "Verify a release") |
| `vulnerabilities_fixed_60_days`, `vulnerabilities_critical_fixed` | Dependabot security updates and OSV (`security.yml`), merged on green by `dependabot-automerge.yml`; code-scanning alerts block the merge (`agent-review-gate.yml`) |
| `no_leaked_credentials` | secret scanning and push protection are on (`docs/runbooks/repo-settings.md`); secrets only in Actions secrets and Worker secrets |

## Analysis

| Criterion | Evidence |
|---|---|
| `static_analysis`, `static_analysis_common_vulnerabilities`, `static_analysis_fixed`, `static_analysis_often` | CodeQL `security-extended` on every pull request and weekly (`security.yml`), ESLint, Trivy on the image; findings are fixed before merge (`AGENTS.md`) |
| `dynamic_analysis`, `dynamic_analysis_unsafe`, `dynamic_analysis_enable_assertions`, `dynamic_analysis_fixed` | the Playwright suite runs the real app in Chromium, and nightly in Firefox and WebKit too, with CSP and console-error guards; the language is memory-safe (TypeScript), so the memory-unsafe criteria are n/a; `fast-check` property tests |

## Keeping it true

- A change to a workflow, the licence or the security policy touches this page in the same pull request.
- The owner re-checks the answers on bestpractices.dev when the page changes; the badge level is shown in the README only when the site says "passing".
