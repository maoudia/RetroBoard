# Design

## Where each piece lives

| Piece | Layer | Notes |
|---|---|---|
| Export watermark (set of manifest heads included in the last `.rbv`) and `isNewerThanLastFile` | `packages/sync` | Pure over manifests. |
| Last file time, hint state | `apps/web/app/stores/vault.ts` | Per-device, sealed preferences of the device. |
| Stable file name | `packages/sync` (`.rbv` writer) | `retroboard-<slug of label>.rbv`, lowercase ASCII, at most 64 characters, the same rules as `Names safe on every file system`. |
| `launchQueue` adapter | `apps/web/app/adapters/file-launch.ts` | Feature-detected; no-op elsewhere. |
| Manifest `file_handlers` | `apps/web/public/manifest.webmanifest` | `accept: { "application/x-retroboard-vault": [".rbv"] }`, `action: "/boards"`. |

## 1. Update hint

The hint appears when all hold: no folder, cloud or rendezvous peer synced in the last 10 minutes; the local manifests have heads newer than the watermark; no phase is running. Pressing the shield in that state calls the existing share export with the stable name. The share sheet itself is the platform's; we cannot pre-select iCloud Drive, and the guide shows the two taps.

## 2. Open latest

The `<input type="file" accept=".rbv">` already exists; the change is a visible entry point on the board list when the hint conditions say the device may be behind, plus the file handler on installed desktop Chromium. A file older than the local copy merges as a no-op (union), so there is nothing to warn about.

## 3. iOS wording

Feature detection: no `showDirectoryPicker`, `navigator.canShare({ files })` true. The sheet then puts the file path first with the iCloud wording, followed by "My devices sync when open together" once `vault-device-rendezvous` ships.

## Alternatives for iCloud (for the maintainer)

| Option | Gives | Cost or conflict |
|---|---|---|
| File round trip (this change) | Works today on every iPhone | Manual, reminded |
| Device rendezvous (`vault-device-rendezvous`) | Automatic when devices are open together | None |
| Native iOS wrapper with an iCloud ubiquity container | Real iCloud folder sync, background refresh | Apple developer fee, App Store review, a second codebase |
| CloudKit JS | iCloud from the web | Third-party script (CSP), developer account; rejected |

## Security and privacy note

No new traffic; the relay sees nothing. iCloud (or wherever the person saves the file) sees one `.rbv` file of padded sealed objects and its versions, as today. The stable file name reveals the vault label slug to whoever can list the person's files; the settings let the person change the label, and the default label is "vault" unless they choose otherwise.

## Decisions that need the owner

1. Default label in the file name: "vault" (private) or the profile name (clearer).
2. Whether to pursue a native wrapper later (out of scope here).
