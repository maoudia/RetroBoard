# Export map

Where data leaves RetroBoard, and where each exit goes (change `export-consolidation`, task 1.1). Written from the code of the web app on 2026-11-29; a new feature that saves a file, copies text or opens a data door adds a row here and picks one of the three doors below.

The search that produced the inventory (run from the repository root, it must list no entry point missing from the tables):

```bash
grep -rnE "<ExportAction|useExportAction|window\.print|mailto|type=\"file\"" apps/web/app
```

## Target: three doors

| Door | Where | Meaning |
|---|---|---|
| **Export** | toolbar button, one dialog (`ExportDialog.vue`) | everything about the board in front of you: files, copies, destinations, the report, "actions only" as a filter, the board file and its restore |
| **My data** | Profile (`ProfileDialog.vue`) | everything that is mine and not a board: settings, teams, the library, the sealed vault file (`sync-ux`) |
| **Share** | toolbar button (`ShareDialog.vue`) | people and links only: invite link, join code, QR, chat and email text |

The recovery key stays in Sync (`SyncSettings.vue`): it is a secret to keep safe, not an export. Mixing it with exports would be a security mistake.

Every file save and every copy goes through the shared export action (`composables/useExportAction.ts`, `components/ExportAction.vue`); `apps/web/test/export-action.test.ts` fails when a component calls the file or clipboard port itself. The adapters are `plugins/ports.client.ts` and `utils/export.ts`.

## Names, icons and passphrase

One icon per file type (`utils/file-kind.ts`). Board files are named `<board>[-<qualifier>]-<date>.<ext>`; the others `retroboard-settings-<date>.json`, `<team>-<date>.retroteam`, `poker-estimates-<date>.csv`. A passphrase (12 characters at least) seals a file as `<name>.sealed` (`utils/sealed-file.ts`: Argon2id and AES-256-GCM); the report keeps its own self-decrypting HTML (`-encrypted.html`), and the board file is encrypted already. Copies are never encrypted.

## Export (toolbar button, `ExportDialog.vue`)

Anyone with the board. "Actions only" filters every destination but Jira (actions already) and Backup (the whole board).

| Destination | Gives | `data-testid` |
|---|---|---|
| Files | Markdown, CSV, JSON and SQLite (advanced, schema in `export-sqlite.md`), Markdown copy | `export-md`, `export-csv`, `export-json`, `export-sqlite` |
| Jira | actions as CSV | `export-actions` |
| Confluence, Google Docs | rich copy | `export-copy-docs` |
| Google Sheets | TSV copy and file | `export-copy-sheets`, `export-sheets-file` |
| Slack | copy, or post to a webhook (ADR-0033) | `export-copy-slack`, `slack-post` |
| AI agents | bundle, RAG chunks and sections | `export-agents-file`, `export-rag-jsonl`, `export-rag-md` |
| Retro report | HTML file, print | `report-download`, `report-print` |
| Git repository | Markdown or JSON file and the commands that commit it; no push, no token | `export-repo`, `repo-snippet-copy` |
| Backup | encrypted board file and its restore (when `canUseBoardFile()`), JSON copy | `export-retro`, `import-retro`, `export-backup-json` |

"Save a board file" (the proposal on the boards page) and "Save a file" (`durability-save` in the profile) open Export on Backup; in a poker room the profile row covers the room and opens the room's export, and the room proposes a file once, when its cards turn over (`durability-propose-save`).

## My data (Profile, advanced mode, `MyData.vue`)

| Entry | Content | `data-testid` |
|---|---|---|
| Settings file | save and open | `settings-export`, `settings-import` |
| Teams (`TeamShare.vue`) | encrypted link, `.retroteam` file, open one | `team-link-make`, `team-file-export`, `team-file-import` |
| Library | the list of the boards page, same buttons | `my-data-library-toggle` |
| Vault file (`SyncFile.vue`) | save and open the `.rbv`, last-saved line | `sync-file-save`, `sync-file-pick` |
| Protected file | gives back the file inside a `.sealed` export | `my-data-protected` |

## Share and the rest

| Where | Content |
|---|---|
| `ShareDialog.vue` | board or poker-room link (copied, never printed for a room), chat text, passcode, facilitator link (copies), `mailto:` invite: people and links only |
| `ExportDialog.vue` with `poker` (room's Export, `poker/PokerBar.vue`, key `e`) | the session of a room (change poker-in-retroboard, task 4.2): the same destinations but Repository and Backup; Markdown, Jira CSV (`Issue key, Summary, <estimate field>, Rounds, Consensus`), JSON `kind: "poker"` (`packages/exporters/schema/poker-export.schema.json`), the text card, Docs, Sheets, Slack, agents; "Estimates only" and "Include who voted what" (off, and off again after each export) |
| `export/PokerReportPane.vue` | the estimation report, plain or sealed (`-encrypted.html`), task 4.3 |
| `PasscodeField.vue` | generated passcode (copy), part of creating a board or an estimation room |
| `poker/PokerStories.vue` | "Copy for Jira": table and CSV of the decided estimates, keyed by issue key |
| `SyncSettings.vue` | recovery key: printed, saved or copied. It is a secret to keep safe, not an export, and stays with Sync |

## Imports that stay where they are

`WaitingForBoard.vue` (`waiting-restore`, a state of the board page), `CarryOverPicker.vue` (`carry-file`, a step of creating a board) and the Jira import of a poker room (`PokerImport.vue`).
