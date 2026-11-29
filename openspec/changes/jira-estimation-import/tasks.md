# Tasks

## 1. Findings and parsers

- [x] 1.1 (done 2026-11-29, findings in the pull request: Atlassian's 3LO token exchange takes a `client_secret`, PKCE for Jira Cloud is an open request (ECO-283, OAUTH20-2491) and Atlassian's rules forbid apps that collect users' API tokens, so tier 4 needs a secret of ours and is not feasible; no new origin and no new ADR, ADR-0043 stands; fixtures with invented content are in `packages/exporters/test/fixtures/jira`) Spike, written up in the pull request: what a browser page can and cannot do against Jira Cloud today (CORS with an API token, the 3LO route and whether the code exchange can be done without a secret, PKCE support), what a Jira list copy puts on the clipboard (HTML and text), and what a "current fields" CSV looks like with the estimate field under its several names; decide whether tier 4 (direct read and write-back) is feasible without a secret of ours or a new origin and, if a new origin is needed, write the ADR with `pnpm adr:new`; verify the findings are linked to sources and fixtures with invented content are committed
- [x] 1.2 (built in `packages/exporters/src/jira-import.ts`, tested in `packages/exporters/test/jira-import.test.ts`) Pure parsers in `packages/exporters`: Jira CSV (quoting, multi-line cells, BOM, delimiters, the estimate field mapping), rich-clipboard table and tab-separated text, key and link extraction; stories with key, title, type, existing estimate and link; verify unit tests on the fixtures, hostile input (formulas, huge cells, 10,000 rows with a cap, invalid UTF-8) and that nothing is evaluated or fetched

## 2. Into the room

- [x] 2.1 (built in `apps/web/app/components/poker/PokerImport.vue` and `apps/web/app/poker/import.ts`; the "drop a file" path is the sheet itself and the file chooser, tested in `tests/e2e/poker-jira.spec.ts`; the room keeps the mapped column as `estimateField`, an import of a key the list holds updates its story in the fold) Import dialog in the room: paste, drop a file or choose one, preview with row errors and a mapping step for the estimate field remembered per room, idempotent by key, a cap with a clear message; verify e2e with each fixture, a repeat import that updates instead of duplicating, and axe
- [x] 2.2 (`proposeDeck` in `packages/application/src/estimation/decks.ts`, shown in the import dialog, ticked while nobody has voted, and a round nobody voted in takes the new deck) Deck proposal from the existing estimates (Fibonacci, modified Fibonacci, T-shirt or a custom deck for values that fit no preset); verify unit tests of the proposal on the fixtures
- [x] 2.3 (`jiraSite` is a room setting of the encrypted ledger, validated by the fold as an https origin; the key is a link in the story list and above the table, built by `issueLink` so no other host or scheme gives one) Jira link kept in the encrypted room, each story's key as a link that opens in a new tab with `rel="noopener noreferrer"`, only `https` links to the site the person gave; verify unit tests that other schemes and other hosts are refused and an e2e

## 3. Back to Jira

- [ ] 3.1 (the pure `toJiraCsv` and `toJiraTable` are built, unit-tested and round-trip through the parsers; still to do: the button through the shared export action of `export-consolidation` 2.1, which is not built) "Copy for Jira": a rich clipboard table and a CSV keyed by issue key with the estimate in the mapped field name, through the shared export action of `export-consolidation`; verify exporter snapshot tests, and that the CSV re-imports through the parsers of 1.2 unchanged

## 4. Guide

- [x] 4.1 (chapter `jira`, `docs/user-guide/<fr|en>/jira.md`; the copy-back step reads "enter the estimates in Jira" until 3.1 lands) Guide chapter "Estimate your Jira stories" (fr and en) with the two-minute path (copy from Jira, paste, vote, copy back), manifest updated, `pnpm docs:tour && pnpm docs:guide`; verify `pnpm docs:check`

## 5. Direct read and write-back (only if 1.1 says it is possible)

- [x] 5.1 (closed "not pursued": the spike of 1.1 found that the code exchange needs a client secret of ours; tiers 1 to 3 are the product and the limitation goes in the guide chapter) Decide with the owner from the spike and, if go, specify the flow in a design note and a spec delta before any code; verify `openspec validate jira-estimation-import --strict`. This group is deliberately a decision, not an implementation, and is closed with "not pursued" if the spike finds that a secret or an origin of ours is required
