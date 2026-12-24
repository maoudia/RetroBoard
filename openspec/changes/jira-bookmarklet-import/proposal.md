# Proposal

## Why

The maintainer wants a smooth way to bring Jira tickets (titles, and ideally their content) into RetroBoard, turn them into posts, then estimate them.

What already works, and stays: `jira-import` brings stories into a poker room by paste, CSV or keys, with no token and no request to Jira, and "Copy for Jira" sends estimates back. `board-estimation` puts tickets on a board as notes in a "Tickets" column and estimates **a single column** in an estimation phase (the part the maintainer likes). So "create retro posts then estimate them" already exists; what is rough is getting the tickets out of Jira: copying a backlog list loses the description, and a CSV export takes several clicks.

Collision, stated plainly: connecting to Jira's API from RetroBoard needs either a token (refused by `openspec/config.yaml` and ADR-0043, "never by a token") or OAuth with a client secret and a server (refused by zero infrastructure and no server storage), and calling `*.atlassian.net` from the page adds a third-party origin to the CSP. None of those is proposed.

Closest workable design: a **bookmarklet** ("Send to RetroBoard") that the person runs on their own Jira page. It runs in the Jira tab, under the session the person already has, reads the issues shown (a backlog, a board, a filter or one issue) through Jira's same-origin REST API, and puts a RetroBoard payload on the clipboard. RetroBoard's existing import reads it on paste. RetroBoard itself never calls Jira, holds no token, and its CSP does not change.

Out of scope: any token, OAuth or server; writing to Jira (stays human, through "Copy for Jira"); a browser extension or a Jira Forge app (listed as alternatives); Jira Server/Data Center versions older than REST v2.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `jira-import`: a bookmarklet capture that carries titles, descriptions, type, estimate and link, read by the existing paste import of poker rooms and boards.

## Impact

- `packages/integrations` or `apps/web/app/utils` (payload parser, pure), a bookmarklet source built into a `javascript:` URL by a script, the Jira import dialog (a "Get the bookmarklet" panel), i18n `jira.*` in fr and en, `docs/integrations.md`, the user guide.
- A new ADR: "Jira tickets can come from a bookmarklet run on the Jira page" (amends ADR-0043, does not supersede it).
- Board and estimation contexts unchanged; notes made from tickets are ordinary notes, so no new relay traffic beyond the existing batched import.

## Priority (readiness review of 2026-12-24)

P2 for production: the estimation feature is production ready without it (paste, CSV and keys already work with no token). Its only dependency from the review is the error vocabulary of `poker-input-and-wording-clarity`; the paste import must not stay silent on a bad payload, so the new payload reuses that list. It does not block lifting the Beta mark (`estimation-production-gate`).
