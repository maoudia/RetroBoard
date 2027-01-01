# Simplify delivery

## Why

A change reaches users after three identical runs of the browser gate (pull request, main, release branch), and the nightly runs 17
Playwright jobs, 11 of them on Firefox and WebKit, that time out or fail on software rendering. The owner asked for a simpler delivery and a
test matrix limited to well-known screen sizes.

## What Changes

- The browser gate is defined once (`e2e.yml`); `quality.yml` calls it. Four shards instead of six.
- The release branch skips the browser jobs when it only moves the version and the changelog: its parent passed them on main.
- The nightly runs every spec on desktop Chromium and the layout specs once on Firefox, WebKit, a phone, a tablet and a TV.
- Specs that loop over sizes use one list: phone, tablet, laptop, TV (`tests/e2e/screens.ts`).
- The jobs that ran the rest of the e2e suite after every merge go away: the nightly runs those specs.
- The `:workerd` fallback image, announced for one release in November 2026, is no longer built.

## Out of scope

The required checks of `main` keep their names. Mutation testing and the security scans do not change.

## Impact

- Specs: `quality-reporting`.
- Cost: fewer runner minutes; no relay traffic, no user-facing change.
- Given up: Firefox and WebKit no longer run the specs outside the layout list.
