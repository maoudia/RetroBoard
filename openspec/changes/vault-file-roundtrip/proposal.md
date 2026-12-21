# Proposal

## Why

Captain's intent (2026-12-21): "use iCloud folder in iOS" to sync vaults.

Platform limit, plainly: **a web app on iOS cannot keep access to an iCloud Drive folder.** Safari and every iOS browser (all WebKit) have no `showDirectoryPicker`; the origin private file system is private to the browser and never appears in Files or iCloud Drive; Web Share Target and file handlers are not available to home-screen apps on iOS; there is no background run. iCloud's own web API (CloudKit JS) needs a third-party script and an Apple developer account, which the strict CSP and the zero-cost rule forbid. So "the app writes into my iCloud folder by itself" is not possible from the web on iOS today.

What already works (spec `storage-vault`, archived `sync-ux` group 4): the sealed `.rbv` vault file, exported through the share sheet ("Save to Files" lands in iCloud Drive) and imported through a file input that opens the Files app (iCloud Drive included), merged by union. On desktop, the folder path works with the iCloud Drive folder of a Mac or of iCloud for Windows.

What hurts: the round trip is manual and forgettable. The person does not know when their iCloud copy is stale, each export asks where to save, and each import is a hunt in Files.

The closest workable design: make the `.rbv` round trip through iCloud Drive (or any Files location) a two-tap habit the app reminds about, with one stable file name so iCloud keeps a single file and its versions, and a fast "open latest" on the way back. Combined with `vault-device-rendezvous` (devices open together) and `vault-passkey-unlock` (Face ID instead of the password), the iPhone experience becomes: open, Face ID, synced; and when the other device is not around, one tap to "Update my iCloud copy".

## What Changes

Three task groups.

1. **One stable file, one tap to update.** The export always proposes the same file name (`RetroBoard-<vault label>.rbv`, safe ASCII), so "Save to Files" offers to replace the previous copy in iCloud Drive and iCloud keeps its version history. The shield gains a hint state "Changes not yet in your file" when the local copy has segments newer than the last saved file and no other carrier is connected; pressing it on such a device opens the share sheet with the file directly (one tap, then "Save to Files"). The hint is never an error and never appears during a running phase.
2. **Open the latest file quickly.** On open, a device with no live carrier shows a quiet "Open your latest vault file" action that opens the file picker filtered to `.rbv`; importing a file merges by union as today and records its time so a stale file (older than the local copy) is accepted silently with no loss. Where the platform supports it (desktop Chromium installed app), the manifest declares a `file_handlers` entry for `.rbv` and the app reads it through `launchQueue`, so double-clicking the file in a synced folder opens and merges it.
3. **Say it straight.** The onboarding sheet on iOS names the path ("Save the vault file to iCloud Drive with the share sheet") as the iCloud answer, with one sentence on why the app cannot write to iCloud by itself, and the alternatives: the device rendezvous, pairing, OneDrive once enabled, a Mac with the folder path. Guide, owner checks on a real iPhone.

Out of scope: a native iOS app or App Clip (would reach iCloud Drive with the ubiquity container, but needs an Apple developer account and an App Store presence: a separate product decision, listed as an alternative), CloudKit JS, a Shortcuts automation shipped by us (a person may build one; the guide may mention it once tested), Web Share Target on Android (needs a service worker POST handler; the app has no service worker today), any server copy.

Bounded contexts: Profile (vault), the web app (shield, sheet, manifest). Relay traffic: none.

Collisions: the ask "use the iCloud folder on iOS" collides with a platform limit, not a hard rule; the design above is the closest. A native wrapper is the only full answer and conflicts with nothing in the hard rules except cost (Apple developer programme fee), so it is left to the maintainer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `storage-vault`: a stable file name and the freshness of the last file.
- `user-storage`: the update hint, "open latest", the `.rbv` file handler and the iOS wording.

## Impact

- Web: `stores/vault.ts` (last file time and segment watermark), shield hint state, `SyncSheet.vue`, `SyncSettings.vue`, `apps/web/public/manifest.webmanifest` (`file_handlers`), a small `launchQueue` adapter, i18n fr and en, guide chapter `sync.md`.
- Sync: a watermark of the newest segment included in the last export (`packages/sync`).
- Docs: `docs/owner-checks.md` (iPhone: replace in iCloud Drive, version history, open from Files; macOS and Windows installed app: double-click a `.rbv`).
- Open input: the captain's screenshots are not available yet; they may change where the hint and the action sit.
