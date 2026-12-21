# Design

- **Application** (`packages/application`): `buildDemoRetro(locale, clock)` returns the list of domain commands that produce the example (columns, notes with fictitious authors, groups, votes, actions, phase). Pure and unit tested; the text comes from i18n keys (`demo.*` in `packages/i18n` fr and en), so the example is translated and passes the pseudo-locale check.
- **App**: the landing's solo entry gets the toggle; the solo page replays the commands into the local ledger before first paint; the "Demo" chip and "Start empty" (a new solo board) in the toolbar.
- **Fictitious people** are presence-free authors with fixed names and avatars from the existing avatar set; no real names, no third-party content.

## Security and privacy

Nothing leaves the tab, as in solo mode today; no WebSocket is opened.
