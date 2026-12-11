# Proposal

## Why
Owner feedback 2026-11-03: export to GitHub or GitLab (encrypted or not), to any drive as a backup, to SQLite, with better icons, and export of user settings. Extends `export-hub` (which stays the base panel).

## What Changes
- Push-free destinations first: a "Repository" export produces a Markdown or JSON file (optionally encrypted) plus a ready-to-run `git` or `gh` snippet; a direct API push is not part of this change (it would add third-party origins to the CSP).
- "Backup" export to a file the user saves in any drive folder (see `user-drive-storage` for automatic sync).
- SQLite export: a `.sqlite` file with tables for board, columns, notes, votes, actions, built in the browser (by a small writer of the file format, no WebAssembly).
- User settings export and import (JSON, optionally encrypted with a passphrase).
- New file-type icons per destination in the export panel.

## Capabilities
### New Capabilities
<!-- none -->
### Modified Capabilities
- `export`: repository, backup, SQLite, settings export, icons.

## Impact
`packages/exporters` (pure functions, snapshot tests), export panel, lazy WASM asset (size budget check), no new dependency. No relay change; no token is asked for.
