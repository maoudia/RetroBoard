# Proposal

> Replaced by `device-sync-chain` (2027-01-02), which takes over the meeting room described here. Do not implement this change; the owner decides when to delete it.

## Why

Captain's intent (2026-12-21): "find an easy way to sync our retro vaults with boards and user and teams information ... be super creative to find a real easy solution", on phones too.

What already works (specs `user-storage`, `storage-vault`, `team-space`):

- The vault already carries boards (library and events), preferences, the profile and the local team workspaces with their decks, all sealed. Team and user information therefore already travel with the vault; nothing new is needed for them.
- Carriers today: a folder (desktop Chromium only), the sealed `.rbv` file, OneDrive (built, hidden until the owner registers the app), and device pairing, whose data path syncs the two devices only while both stay on the pairing screen.

What is missing: on a phone, every carrier is a chore. iOS gives a web app no lasting access to an iCloud folder (see `vault-file-roundtrip`), there is no background sync, and pairing is a one-off ceremony. Yet the person's devices are very often open at the same time: the laptop during the retro, the phone in the pocket.

The smoothest path that respects every hard rule: **once two devices are paired, they find each other on their own through the relay whenever both are open, and exchange the missing sealed segments**. The relay already forwards opaque ciphertext in memory. Nothing is stored there, no account is needed, and any cloud carrier stays optional.

## What Changes

Three task groups.

1. **A vault meeting room.** Every paired device derives the same rendezvous room id from the vault key (HMAC with a daily label, so the id changes every UTC day and a relay cannot link days). While the app is open and the vault unlocked, the device joins that room as a normal memory-only room with a small cap on peers, announces its manifest digest, and leaves when the tab hides. A spike checks that the existing room protocol carries this unchanged; if not, the protocol change and its ADR land in this group.
2. **Exchange the missing segments.** Two devices in the room compare manifests and send each other the missing sealed segments, the library and preferences first, board streams only for boards flagged offline or opened, over the WebRTC channel with relay fallback, reusing the pairing data path. The union rules are unchanged.
3. **Show it and let it be turned off.** The shield and Preferences > Sync show "Synced with your other device 12:03"; the onboarding sheet adds "My devices sync when they are open at the same time" after a pairing; a switch turns it off per device. Docs, guide and privacy page.

Out of scope: storing anything on the relay or any server of ours; background sync with no tab open (impossible on iOS); syncing between different people (a vault is personal; teams still travel by team link or file); push notifications; changing the board rooms.

Bounded contexts: Profile (vault), Sharing (pairing and rendezvous), the relay (unchanged unless the spike says so), the sync package.

Free-plan budget: one more room per person with at least two devices open at once. Per open device: a join, one manifest digest per minute while idle and the segment transfer after an edit (debounced like the folder writes, at most one batch per 5 s). Estimate under 15 relay messages per minute per device pair while idle, and zero when the WebRTC channel carries the data. Rooms close when the last device leaves. The design gives the numbers to check against `packages/protocol/src/budgets.ts`.

Collisions with hard rules: none, provided the relay stays memory-only and sees only ciphertext. The relay does observe that some devices meet in a room each day, their count, sizes and timing; the privacy page will say so.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-storage`: own devices sync when open at the same time.

## Impact

- Sync and application: a rendezvous use case over the existing replication and pairing data path (`packages/sync`, `packages/application`).
- Crypto: the daily room id derivation (`packages/crypto`).
- Web: `stores/vault.ts`, the shield status words, `SyncSheet.vue`, `SyncSettings.vue`, i18n fr and en, guide chapter `sync.md`, privacy page.
- Relay and protocol: none expected; the spike of group 1 decides and records it in an ADR.
- Depends on the pairing of `sync-ux` (archived, built) for the shared vault key.
