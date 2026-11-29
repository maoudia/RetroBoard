# Export map

Where data leaves RetroBoard, and where each exit goes (change `export-consolidation`, task 1.1). Written from the code of the web app on 2026-11-29; a new feature that saves a file, copies text or opens a data door adds a row here and picks one of the three doors below.

The search that produced the inventory (run from the repository root, it must list no entry point missing from the tables):

```bash
grep -rnE "ports\.file|ports\.clipboard|navigator\.clipboard|window\.print|mailto|type=\"file\"" apps/web/app
```

## Target: three doors

| Door | Where | Meaning |
|---|---|---|
| **Export** | toolbar button, one dialog (`ExportDialog.vue`) | everything about the board in front of you: files, copies, destinations, the report, "actions only" as a filter, the board file and its restore |
| **My data** | Profile (`ProfileDialog.vue`) | everything that is mine and not a board: settings, teams, the library, the sealed vault file (`sync-ux`) |
| **Share** | toolbar button (`ShareDialog.vue`) | people and links only: invite link, join code, QR, chat and email text |

The recovery key stays in Sync (`SyncSettings.vue`): it is a secret to keep safe, not an export. Mixing it with exports would be a security mistake.

The hits in `apps/web/app/plugins/ports.client.ts` (and `utils/export.ts`) are the adapters of the two ports, not entry points.

## Files saved (file port, `$ports.file.save`)

| # | Entry point | Content | Format | Icon | Wording (i18n) | Rights | Destination door |
|---|---|---|---|---|---|---|---|
| F1 | `ExportDialog.vue`, destination Files, `export-md` | board as Markdown | `<slug>.md` | `lucide:file-text` | `export.md` | anyone with the board | Export |
| F2 | `ExportDialog.vue`, Files, `export-csv` | board as CSV | `<slug>.csv` | `lucide:file-spreadsheet` | `export.csv` | anyone with the board | Export |
| F3 | `ExportDialog.vue`, Files, `export-json` (advanced mode) | board as JSON | `<slug>.json` | `lucide:file-json` | `export.json` | anyone with the board | Export |
| F4 | `ExportDialog.vue`, Jira, `export-actions` | actions as CSV | `<slug>-actions.csv` | `lucide:file-down` | `export.actionsCsv` | anyone with the board | Export |
| F5 | `ExportDialog.vue`, Sheets, `export-sheets-file` | report as TSV | `<slug>.tsv` | `lucide:file-down` | `exportHub.download` | anyone with the board | Export |
| F6 | `ExportDialog.vue`, Agents, `export-agents-file` | bundle for AI tools | `<slug>-for-ai.md` | `lucide:file-down` | `exportHub.download` | anyone with the board | Export |
| F7 | `ExportDialog.vue`, Agents, `export-rag-jsonl` | RAG chunks | `<slug>-chunks.jsonl` | `lucide:file-json` | `exportHub.rag.jsonl` | anyone with the board | Export |
| F8 | `ExportDialog.vue`, Agents, `export-rag-md` | RAG sections | `<slug>-sections.md` | `lucide:file-text` | `exportHub.rag.md` | anyone with the board | Export |
| F9 | `ExportDialog.vue`, Files, `export-retro` (advanced mode) | encrypted board file, restores into the same link | `<slug>.retro` | `lucide:file-lock` | `boardFile.export` | `canUseBoardFile()` | Export |
| F10 | `ReportDialog.vue`, `report-download` | retro report, optionally encrypted with a passphrase | `<slug>-report[-encrypted].html` | `lucide:file-down` | `report.download` | anyone with the board | Export (a destination of the hub) |
| F11 | `ProfileDialog.vue`, `settings-export` | personal settings | `retroboard-settings.json` | `lucide:download` | `profile.settingsFile.export` | this device's person | My data |
| F12 | `TeamShare.vue`, `team-file-export` | a team | `<team>.retroteam` | `lucide:download` | `team.share.file` | team members | My data |
| F13 | `SyncSettings.vue`, recovery key saved as a file | recovery key sheet | `sync.recovery.file` (text) | `lucide:download` | `sync.recovery.save` | the person who set up Sync | Sync (stays) |

Files F1 to F10 go through the preview step (`FilePreview.vue`, `StagedFile`) before the save; F11, F12 and F13 save at once. File names are not uniform: `<slug>` is the board title in the hub and the report, `retroboard-settings.json` for settings, a team slug for teams, a translated name for the recovery key. The target is `<board>-<date>.<ext>` for board files.

## Copies (clipboard port)

| # | Entry point | Content | Icon | Wording | Destination door |
|---|---|---|---|---|---|
| C1 | `ExportDialog.vue`, Files, copy | board as Markdown or plain text | `lucide:copy` | `export.copy` | Export |
| C2 | `ExportDialog.vue`, Docs, Sheets, Slack, Agents, `export-copy-<dest>` | the preview of the destination, rich text for Docs | `lucide:copy` | `exportHub.<dest>.copy` | Export |
| C3 | `TeamShare.vue`, `team-link-copy` | encrypted team link | `lucide:copy` | `team.share.copy` | My data |
| C4 | `SyncSettings.vue`, recovery key copy | recovery key | `lucide:copy` | `sync.recovery.copy` | Sync (stays) |
| C5 | `ShareDialog.vue`, `copy-link` | board link | `lucide:copy` | `share.copy` | Share |
| C6 | `ShareDialog.vue`, `copy-chat` | chat invite text | `lucide:message-square` | `share.copyChat` | Share |
| C7 | `ShareDialog.vue`, `copy-passcode` | passcode | `lucide:key-round` | `share.copyPasscode` | Share |
| C8 | `ShareDialog.vue`, `share-facilitator-copy` | facilitator link | `lucide:copy` | `share.copy` | Share |
| C9 | `PasscodeField.vue` | generated passcode | (field button) | `setup.passcode.copied` | Share (board creation form, stays) |
| C10 | `poker/InviteSheet.vue` | planning poker invite link, direct `navigator.clipboard` | (sheet button) | poker invite | Share (stays; to move onto the clipboard port) |

The error messages differ too: `export.copyFailed`, `share.copyFailed`, silent in `TeamShare.vue` and `SyncSettings.vue`.

## Print and send

| # | Entry point | Content | Destination door |
|---|---|---|---|
| P1 | `ReportDialog.vue`, `report-print` | the report as a printed page | Export |
| P2 | `SyncSettings.vue`, recovery key printed | recovery sheet | Sync (stays) |
| P3 | `ExportDialog.vue`, Slack, `slack-post` | the report posted to a webhook (ADR-0033) | Export |
| P4 | `ShareDialog.vue`, `share-email` | `mailto:` invite | Share |

## Data doors that read a file (imports)

| # | Entry point | Accepts | Destination door |
|---|---|---|---|
| I1 | `ExportDialog.vue`, `import-retro` | `.retro` board file | Export (restore, same dialog as its save) |
| I2 | `WaitingForBoard.vue`, `waiting-restore` | `.retro` board file, when the board is missing | stays (it is a state of the board page, not a menu), same wording as I1 |
| I3 | `ProfileDialog.vue`, `settings-import` | settings file | My data |
| I4 | `TeamShare.vue`, `team-file-import` | `.retroteam` | My data |
| I5 | `CarryOverPicker.vue`, `carry-file` | `.json` or `.csv` of a past retro, to carry actions over | stays (a step of creating a board) |

## Places that look like doors and are not

- `LibraryList.vue` (library page, `LibraryPage.vue`, also meant for Profile): per board it offers open, archive and forget. It exports nothing today. Under "My data" it gets the library as a list, with the same buttons (task 3.2).
- `ShareDialog.vue` offers no file today. Its entries are all copies and a `mailto:` link, so "Share carries people and links only" (task 3.3) is already true of its content; what remains is the team link and file in `TeamShare.vue`, reached from Profile.
- `ExportMenu.vue` is only the toolbar button that opens the hub.

## Where the open changes land

| Change | New exit | Door |
|---|---|---|
| `export-destinations-v2` | repository, backup, SQLite and encrypted files | Export (settings file: My data) |
| `local-data-durability` task 2.2 | "Save a board file" | Export (`ProfileDialog.vue` links to it: `durability-save`) |
| `sync-ux` group 4 | sealed vault file `.rbv` and its last-backup line | My data |

## Findings for the next groups

1. Five components save files and each builds its own button, icon, name and message: `ExportDialog.vue`, `ReportDialog.vue`, `ProfileDialog.vue`, `TeamShare.vue`, `SyncSettings.vue`. Two of them (hub and report) have their own copy of the stage-then-save code. Task 2.1 and 2.2 remove this.
2. The report is reached from the hub (`export-report`, opens a second dialog) and has its own passphrase field and print button. Task 3.1 folds it into the hub.
3. `TeamShare.vue` is mounted in Profile only (`ProfileDialog.vue`); the proposal's "old team entry points redirect for one release" applies to its `data-testid` hooks (`team-share`, `team-link-make`, `team-link-copy`, `team-file-export`, `team-file-import`, `team-file-input`, `team-names`, `team-share-select`).
4. `poker/InviteSheet.vue` bypasses the clipboard port. Out of scope for the file door, noted for the share door.
