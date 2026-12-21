# Proposal

## Why

GitHub Pages (https://maoudia.github.io/RetroBoard/) already hosts the Allure report as its front page, with `/coverage/` and `/mutation/` beside it. Many other reports are generated and then lost in job summaries or 30-day artifacts: Lighthouse scores, the bundle budget, visual regression diffs, the OpenSSF Scorecard, the SBOM, the launch readiness table, the factory scores, the user guide, the ADR index and the specs. The maintainer wants one dedicated site that shows every automated report about the application, and to know what Allure can do there.

What already works (`quality-reporting`): one aggregated Allure report per main commit with a 20-run history, coverage and mutation reports, publication even when a test fails, nothing stored outside Pages.

## What Changes

- The Pages site gets a portal front page (static, built from a manifest) with one card per report: status, date, commit, a link, and its trend when the report has one. The Allure report moves to `/allure/` (the path already redirects there).
- New sections published from data the workflows already produce: `/lighthouse/` (scores per page and form factor), `/bundle/` (budget table), `/visual/` (last visual regression diffs), `/security/` (Scorecard summary, SBOM of the last release, link to code scanning), `/factory/` (factory scores and benchmark results), `/docs/` (the user guide, the ADR index, the OpenSpec specs rendered to HTML), `/build.json` of the deployed release.
- Allure 3 used further: the `awesome` report with its dashboard, quality gates shown on the portal card, the `log`/`csv` plugins for machine reads, a timeline of the e2e shards, and environment info (browser, commit, node). The categories and areas come from `allure-test-categories`.

Out of scope: any server, any storage outside GitHub Pages, analytics on the site, hosting the product on Pages (the product stays on Cloudflare), keeping more than the last report of each kind besides the history files already allowed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `quality-reporting`: the Pages front page becomes a portal of every report; the Allure report is under `/allure/`; new report sections.

## Impact

- `scripts/quality/portal/` (manifest and static builder), `quality-reports.yml`, `nightly.yml`, `release.yml` (upload the extra artefacts to the Pages job): maintainer-approved workflow edits.
- GitHub Pages limits apply (1 GB site, 100 GB a month bandwidth, 10 builds an hour); the size budget is checked in the publish job.
- No product code, no bounded context, no relay traffic.
