# Design

## Portal

`quality/portal.json` lists the sections: id, title, path, the artefact that feeds it, and how to read its status (a JSON path in the artefact). `scripts/quality/portal/build.mjs` (pure apart from file reads, unit-tested) renders `index.html` and `status.json` from the manifest and whatever artefacts the publish job downloaded. A missing artefact shows the card as "not produced by this run" with the date of the last one, never as a pass.

The portal page is plain HTML with one CSS file and no script, in the RetroBoard brand tokens, and serves its own strict CSP through a `<meta>` tag. It is in English (a tooling site, like the reports themselves); the product's fr/en rule applies to the product.

## Sections and sources

| Path | Source | Produced by |
|---|---|---|
| `/allure/` | Allure 3 awesome report + `history.jsonl` | `quality-reports.yml` (exists) |
| `/coverage/`, `/mutation/` | exist | exist |
| `/lighthouse/` | `scripts/quality/lighthouse` JSON | `nightly.yml` |
| `/bundle/` | bundle budget JSON | `quality.yml` |
| `/visual/` | visual diff artefact | visual regression job |
| `/security/` | Scorecard JSON, release SBOM | `scorecard.yml`, `release.yml` |
| `/factory/` | `factory-score` and `factory-benchmark` results | factory workflows |
| `/docs/` | user guide HTML, ADR index, specs to HTML | `pnpm docs:guide`, a small specs renderer |

Every section is replaced by its latest run; only Allure's `history.jsonl` and a `portal-history.jsonl` (one line per publish, last 50, statuses only) are carried over, as Allure's history already is.

## What Allure 3 offers here

- `awesome` report with a summary dashboard, trend charts, and the behaviours view fed by `allure-test-categories`.
- Quality gates (`allure run` / `qualityGate` rules: max failures, min pass rate per tag): shown on the portal card, not gating the product release (the gate stays `pnpm prepush` and Quality).
- Plugins: `csv` and `log` for machine-readable output; `dashboard` for the portal card numbers.
- Known issues and categories files; environment and executor info so a report names its commit and run.

## Where things live

Tooling only: `scripts/quality/portal`, `quality/portal.json`, workflows.

## Security and privacy

The site is public and holds test fixtures, scores and public release data only; no board content exists in CI. No analytics, no third-party origin.

## Alternatives

- One Pages site per report repository: more repos to keep; rejected.
- A docs framework (VitePress, Starlight) for the portal: a heavy dependency for one index page; rejected for now, reconsider if `/docs/` grows.
