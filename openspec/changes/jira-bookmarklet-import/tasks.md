# Tasks

## 1. Decision

- [ ] 1.1 Write the ADR "Jira tickets can come from a bookmarklet run on the Jira page" (amends ADR-0043: still no token, no request from RetroBoard); verify `pnpm adr:check`

## 2. Payload

- [ ] 2.1 Define `retroboard-jira/1` (schema, bounds) and its pure parser next to the Jira paste and CSV parsers, wired into the paste import preview; verify unit tests for valid, hostile, oversized and unknown-version payloads

- [ ] 2.2 Payload and bookmarklet errors (unknown version, malformed, oversized) reuse the reason codes and sentences of `poker-input-and-wording-clarity` (task 1.1 and 1.2); verify the unit tests assert the same codes. Start after that group is merged

## 3. Bookmarklet

- [ ] 3.1 Write `scripts/jira-bookmarklet/` (view detection, same-origin search on Cloud and Data Center, ADF to text, clipboard, toast) and the build step that emits the `javascript:` URL; verify unit tests on recorded Jira responses (fixtures, no live call)
- [ ] 3.2 Add the "From Jira in one click" panel to the poker and board Jira import dialogs with `jira.bookmarklet.*` keys in fr and en; verify an e2e spec that pastes a fixture payload into a board and starts the estimation of the Tickets column, with the CSP guard

## 4. Docs

- [ ] 4.1 Document the bookmarklet and its limits in `docs/integrations.md` and the user guide chapter, regenerate the guide; verify `pnpm verify` and `pnpm docs:guide`
