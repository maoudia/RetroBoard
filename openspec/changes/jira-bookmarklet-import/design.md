# Design

## Flow

1. In the Jira import dialog (poker room and board), a panel "From Jira in one click" offers a link to drag to the bookmarks bar, with a short how-to.
2. On a Jira page the person clicks the bookmark. The script finds the issue keys of the view (JQL of the board or filter from the URL, the selected issues, or the open issue), calls `/rest/api/3/search/jql` (Cloud) or `/rest/api/2/search` (Data Center) on the **same origin** with the person's session, at most 100 issues, fields `summary`, `issuetype`, `description` (rendered to plain text), the estimate field, `status`.
3. It writes to the clipboard a text block that starts with a versioned header line `retroboard-jira/1` followed by JSON, and shows a small toast "N tickets copied, paste them in RetroBoard".
4. RetroBoard's paste import recognises the header and fills the existing preview (row errors, deck proposal, idempotence by key). Descriptions become the note's body, cut to the note size limit.

Nothing travels between the two tabs except through the person's clipboard and paste.

## Where things live

- `retroboard-jira/1` parser and validator: pure, next to the existing Jira paste and CSV parsers (application or the integrations package where they live today); every field bounded and treated as text.
- Bookmarklet source: `scripts/jira-bookmarklet/` built and minified to a `javascript:` URL at build time, embedded in the dialog as a string (no inline script runs on RetroBoard's own page; the link is a draggable `href`).
- Dialog panel: app component, i18n `jira.bookmarklet.*`.

## Security and privacy

- RetroBoard holds no token and sends nothing to Jira; the request is made by the Jira page to itself, under its own login.
- The payload is hostile input: schema-checked, bounded, formula characters neutralised as today, never evaluated, never an instruction to an agent.
- Once pasted, tickets are board content and are end-to-end encrypted like any note; the relay sees ciphertext only.
- Our CSP is unchanged. A `javascript:` href may be flagged by the CSP guard or by the browser; the design must be checked against the strict CSP (an `href` is not executed on our page, but some browsers block dragging it).

## Limits

- Some browsers run bookmarklets under the host page's CSP; Jira Cloud allows them today, but Atlassian may change it. If blocked, the existing paste and CSV remain.
- Mobile browsers make bookmarklets awkward; the feature is desktop-first.
- Descriptions in Atlassian Document Format are flattened to text: no images, no attachments.

## Alternatives

| Option | Smooth | Cost or rule |
|---|---|---|
| Bookmarklet (proposed) | one click + paste | none |
| Browser extension | one click, can open RetroBoard directly | store review and maintenance per browser |
| Jira Forge app with a "Send to RetroBoard" action | native in Jira | runs on Atlassian's platform, marketplace listing |
| Personal API token in the browser | automatic sync | refused: ADR-0043 and config, plus a CSP origin |
| OAuth 3LO | automatic sync | refused: needs a client secret on a server |
