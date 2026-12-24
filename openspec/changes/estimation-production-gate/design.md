# Design

## Exit criteria (the contract)

Machine-checked (E) by `pnpm estimation:check` and the e2e suite, manual (M) in a ten-minute session by someone who did not build it.

| # | Criterion | How |
|---|---|---|
| 1 | Twenty voters and two observers vote and the last peer sees the reveal within 2 s of the click, on one worker, on the local relay and on the node adapter | E: `poker-soak` |
| 2 | Before the reveal no frame, no replica and no storage entry of a non-opener holds a card, room and board phase, normal and post-quantum link | E: `poker-sealed` |
| 3 | A reload of a voter, of the moderator, a late joiner and a relay restart each end with the same table and the own card kept | E: `poker-soak` |
| 4 | A removed person's events are ignored by every replica and their client leaves | E: existing `poker-moderation` plus `poker-soak` |
| 5 | A round limit and a story limit are said in words before and at the limit | E: `poker-limits` (change `poker-long-session-limits`) |
| 6 | An absent moderator is said after 30 s and a co-moderator can continue | E: `poker-continuity` |
| 7 | Every rejected import input has a sentence | E: parser unit tests and `poker-clarity` |
| 8 | No axe violation in nine themes, light and dark, room and phase; keyboard-only round; reduced motion | E: existing `poker-room-contrast`, `estimation-contrast`, `poker-shortcuts` |
| 9 | No horizontal overflow, no clipped control, targets of 44 px on phone, tablet, desktop and TV classes, in fr, en and pseudo | E: existing overflow specs plus `poker-soak` geometry |
| 10 | Entry chunk not grown, estimation chunks absent from the landing and boards, no third-party origin, no CSP violation | E: bundle budget, `estimation-summary`, CSP guard |
| 11 | Guide chapters, FAQ page and help dialog match the product (`docs:check`), in fr and en | E: `pnpm docs:check` |
| 12 | A first-time participant joins from a phone, finds a card and votes without help in under 60 s; the moderator runs three stories including a re-vote without reading the guide | M: two people, the session script in `docs/estimation-readiness.md` |
| 13 | A real two-device session on a real network (phone on cellular, laptop on Wi-Fi) over 30 minutes with a reload and a lock screen | M |
| 14 | The owner's decisions of `report.md` are answered | M |

## Beta removal rule

The Beta mark comes off when criteria 1 to 11 are green on `main` for 7 nightly runs in a row (the nightly gate's own streak command) and 12 to 14 are signed in `docs/estimation-readiness.md` with a date. One pull request does it; reverting it is one `git revert`.

## Rejected

A feature flag for the Beta mark (ADR-0044 removed the flag on purpose); a load test against the production relay (no cost, no data, local adapters are the same code, ADR-0034); a public status page.
