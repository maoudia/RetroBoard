# Proposal

## Why

The Allure report (`quality-reporting`, change `allure-report-aggregation`) aggregates thousands of unit, end-to-end and mutation results, but they arrive grouped only by file and by Allure's default suites. Nobody can answer "how healthy is the poker room" or "is every failure today the same flaky relay test" without reading the list. The maintainer wants categories good enough to read the report by product area and to see where the suite is complete.

What already works: one aggregated report per main commit, history of 20 runs with flaky detection, coverage at `/coverage/`, mutation at `/mutation/` with its ratchet, coverage ratchets that never drop (`code-health`).

## What Changes

- Every result carries an Allure `epic` / `feature` / `story` derived from one map of product areas (bounded contexts and capabilities), not from hand-written labels in each test.
- Failure categories (`categories.json`): product defect, flaky, infrastructure (browser crash, timeout of the runner), surviving mutant, known issue.
- Tags for the kind of test (unit, e2e core, e2e rest, mutation, a11y, visual) and for the OpenSpec capability a test covers.
- A per-area summary (tests, pass rate, line coverage, mutation score) as an Allure environment/summary widget, and a check that every product area has at least one test of each kind it needs.

On "100% everywhere": a 100% pass rate on main is already the gate. A 100% line or mutation coverage target in every package is not proposed as a gate: it would push tests written for the number, and the domain package already holds the strictest floors. The change instead makes each area's numbers visible and lets the existing ratchets (which only go up) be set per area. Whether some areas (domain, crypto, protocol) should aim at 100% is an open question for the maintainer.

Out of scope: new tests, changing the ratchet floors, any product code, a second report tool.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `quality-reporting`: results are categorised by product area, failure kind and test kind, with a per-area summary.

## Impact

- `scripts/quality/` (area map, labelling step, `categories.json`, summary), `apps/web/vitest` and Playwright Allure reporter options, `scripts/quality/mutation-allure.mjs`.
- `.github/workflows/quality-reports.yml` only if the categories file must be copied in the generate step: a maintainer-approved workflow edit.
- No bounded context of the product is touched; no relay traffic; no bundle change.
