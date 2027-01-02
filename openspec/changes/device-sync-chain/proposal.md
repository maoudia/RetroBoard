# Proposal

## Why

Keeping boards on two devices takes too many decisions today. Before "Add another device" even appears, a person must connect a folder or an account, choose a password of 12 characters, store a recovery key and tick two boxes. Then the two devices exchange their boards only while both stay on the pairing screen: the next edit does not follow. On a phone, where no folder can be picked, this is close to no sync at all.

The owner asked (2027-01-02) for sync across devices inspired by the sync chain of Brave, with a QR code, and above all very easy to use. Brave shows the right model: no account, one secret shared by the devices, a list of devices, and nothing else to choose. One part cannot be copied: Brave keeps the encrypted data on a server it operates, and RetroBoard stores nothing on a server. Here the devices are the storage: each one holds a full sealed copy and passes on what it has received, so a change travels along the chain from device to device.

Most of the machinery exists: the sealed vault and its merge by union, the one-time code and QR code (ADR-0050), the direct channel between two devices. This change removes the steps around it and makes it last.

## What Changes

- **Link two devices with one QR code.** The shield opens a sheet that shows a QR code at once. The other device scans it with its camera, each device confirms with one press, and both have the same boards. No account, folder, password or recovery key is asked. Either device can show the code: there is no main device and no choice to get wrong. A short code to type stays for devices with no camera.
- **The chain keeps syncing.** From then on, linked devices find each other whenever two of them are open, and exchange what each one lacks, without returning to any screen. Each device passes on what it received: the office laptop gets what was written on the home computer through the phone, even if the two computers are never open together.
- **My devices, in one picture.** The sheet draws the devices as a chain, each with a name given automatically and a state in words: "Up to date", "3 changes waiting: open RetroBoard on iPhone". One press links another, renames, removes or leaves.
- **Sync is offered where it is missed.** Today it lives behind one shield and deep in the preferences. The same "Link a device" sheet opens from the library (and first of all from an empty one: "Your boards are on another device? Scan its code"), the recent boards of the home page, the profile, the end of a retro and the poker room. The shield says the state in words on first sight.
- **Everything is encrypted, and post-quantum.** The owner's rule (2027-01-02): linking, syncing, storing and changing the key always use the post-quantum suites of the product. There is no classical fallback and no switch: a device or a vault too old for them is asked to update first. This builds the hybrid pairing that ADR-0050 left open, for the typed code as well as the QR code.
- **Removing a device is real.** The chain changes its key, the removed device receives nothing more, and the others follow on their own the next time they meet.
- **The password moves to where it is needed.** It is asked only when a copy leaves the devices (folder, account, server, vault file), not to link devices. This changes the rule "no sync without a password": a chain is still always encrypted, with a random 256-bit key sealed on each device.
- **Folders, OneDrive, servers and files stay**, folded under "Other ways". A person who uses one can add a chain, and the two work together.
- **Replaces `vault-device-rendezvous`** (0 of 7 tasks started), whose meeting room through the relay is task group 4 of this change.

## Out of scope

- Any storage on the relay or on a server of ours. Two devices that are never open at the same time, with no third device between them and no folder or account, do not sync, and the product says so.
- Sync while the application is closed, and push notifications (browsers on a phone do not allow the first, ADR-0045 excludes the second).
- Sharing a library between people: a chain belongs to one person; a team shares boards by their links.
- A chain phrase of 24 words as in Brave: a secret that never expires and opens everything is easy to leak. The code lives two minutes and works once.
- Changing what the vault holds, the board rooms or the links of boards.

Bounded contexts: team-space (local: the vault, the library and the devices of a person) and access (linking, keys). The relay is unchanged unless the spike of task 1.2 says otherwise.

Free-plan budget: one more memory-only room per person with two linked devices open at once, and none for everybody else. Idle: no application message. On arrival: at most 3 small frames per device. After an edit: at most one batch every 5 seconds (12 messages a minute), and none through the relay once the direct channel is open. The estimate is to be checked in task 1.2 before anything else is built.

## Capabilities

### New Capabilities

- `device-chain`: linking the devices of one person, their continuous sync, the list of devices, removal and leaving.

### Modified Capabilities

- `user-storage`: the onboarding sheet starts with linking a device; the password is asked before a copy leaves the devices; pairing can be started from either device and its exchange goes on afterwards.
- `storage-vault`: a vault that lives only on linked devices has no password; its key is sealed by each device.

## Impact

- `packages/crypto` (meeting room id, key change), `packages/sync` and `packages/application` (chain membership, exchange over the existing transfer), `packages/domain` (limits).
- `apps/web`: `stores/vault.ts`, `adapters/pairing`, `SyncSheet.vue`, `PairHost.vue`, `PairJoin.vue`, `SyncSettings.vue`, the shield, the nudge; fr and en words; lazy chunks, so that the first load of a board does not grow.
- Documentation: user guide chapter `sync`, privacy page, `docs/architecture.md`, two ADRs (chain without a password, meeting room and key change).
- `vault-passkey-unlock` and `vault-file-roundtrip` stay valid; where they name `vault-device-rendezvous`, read this change.
