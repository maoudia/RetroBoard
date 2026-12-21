# Tasks

## 1. Portal

- [ ] 1.1 Write `quality/portal.json` and `scripts/quality/portal/build.mjs` (index, `status.json`, `portal-history.jsonl`, missing-report cards, size budget) with unit tests on fixture artefacts; verify the built index opens locally with no script and no external request
- [ ] 1.2 Publish the portal at the root and the Allure report under `/allure/` in `quality-reports.yml` (maintainer-approved workflow edit); verify on the next main run that every existing link still works

## 2. New sections

- [ ] 2.1 Upload Lighthouse, bundle budget and visual diff artefacts and publish them under their paths (maintainer-approved workflow edits); verify their cards on a main run
- [ ] 2.2 Publish the Scorecard summary, the last release SBOM and the factory scores; verify their cards
- [ ] 2.3 Render the user guide, the ADR index and the OpenSpec specs under `/docs/`; verify links from the portal

## 3. Allure 3

- [ ] 3.1 Switch to the `awesome` report with dashboard, environment and executor info, and add the `csv` plugin; show the quality gate result on the portal card; verify a local `allure generate` and the card status on a fixture

## 4. Docs

- [ ] 4.1 Describe the portal and each section in `docs/quality.md`; verify `pnpm verify`
