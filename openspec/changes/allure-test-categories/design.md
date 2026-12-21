# Design

## Area map

One file, `quality/test-areas.json`, maps path globs to an area: `{ "epic": "Board", "feature": "Voting", "capability": "voting" }`. Unit tests are matched by file path, e2e specs by spec file, mutation results by package. The labelling is done after the run, on the raw `allure-results` JSON (a pure script `scripts/quality/allure-label.mjs`), so no test file changes and a new test is labelled the moment it lands in a mapped folder. A test that matches no glob gets the epic `Unmapped`; a unit test of the script fails when `Unmapped` is not empty on the repository.

A test may still set its own `story` with `allure.story()` when a feature has several flows; the script never overwrites a label already present.

## Failure categories

`quality/allure-categories.json` copied as `categories.json` into the results before `allure generate`:

| Category | Rule |
|---|---|
| Surviving mutant | result from `mutation-allure.mjs` (label `kind=mutation`) |
| Infrastructure | message matches browser crash, `Target closed`, `ECONNRESET`, runner timeout |
| Flaky | Allure's own flaky flag (history) |
| Known issue | test tagged `known-issue:<issue number>` |
| Product defect | any other failed assertion |

## Per-area summary

`scripts/quality/area-summary.mjs` reads the labelled results, `coverage/coverage-summary.json` and `mutation/summary.json` and writes `area-summary.json` and an Allure `environment.properties` block. The completeness check lists, per area, which kinds are expected (`quality/test-areas.json` carries `expects: ["unit", "e2e"]`) and which are missing; it is reported, not gating, until the maintainer sets the per-area floors.

## Where things live

Tooling only: `scripts/quality/*` and `quality/*.json`. No domain, application, adapter or app code.

## Security and privacy

Reports hold test names, messages and screenshots of fixture boards only; nothing from real boards. The relay observes nothing new.

## Alternatives

- Labels written in each test (`allure.epic()`): thousands of edits and drift; rejected.
- Allure 3 `awesome` report filters by path only: no product-area view; kept as default view, the area labels add the second view.
