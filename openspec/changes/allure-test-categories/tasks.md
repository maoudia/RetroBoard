# Tasks

## 1. Product areas

- [ ] 1.1 Write `quality/test-areas.json` covering every test folder (unit, e2e, mutation packages) with epic, feature, capability and expected kinds; verify with a unit test that every test file of the repository matches one entry
- [ ] 1.2 Write `scripts/quality/allure-label.mjs` (pure, adds epic/feature/capability/kind labels to raw results, keeps existing labels) with unit tests on fixture results; verify `Unmapped` is empty on the repository
- [ ] 1.3 Run the labelling before `allure generate` in the reports job (maintainer-approved edit of `quality-reports.yml` if the step cannot live in an existing script); verify a local `allure generate` shows the behaviours view by area

## 2. Failure categories

- [ ] 2.1 Write `quality/allure-categories.json` with the five categories and copy it into the results; verify with fixture results that a crash, a mutant and a tagged known issue land in their categories

## 3. Area summary

- [ ] 3.1 Write `scripts/quality/area-summary.mjs` joining labelled results, coverage summary and mutation summary into `area-summary.json` and the report's environment block, with unit tests; verify the missing-kind list on a fixture
- [ ] 3.2 Document the area map, the categories and how to read the report by area in `docs/quality.md`; verify `pnpm verify`
