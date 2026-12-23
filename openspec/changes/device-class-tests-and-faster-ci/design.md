# Design

- `tests/e2e/layout.json` lists the specs of the device-class projects (`testMatch` in `playwright.config.ts`), a file-level selection instead of a per-test tag: no spec is reindented.
- `scripts/ci/scope.mjs` holds the two decisions of e2e.yml (documentation-only detection, gate verdict) so they are unit tested; the workflow only calls it.
- The gate jobs keep the required check names. They run with `if: always()` and fail on any shard result other than success, or skipped after a positive documentation-only answer.
