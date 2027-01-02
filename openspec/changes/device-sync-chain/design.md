# Design

## Context

See `proposal.md` for the why. What exists and is reused:

- The vault: immutable sealed segments, one manifest per device with a device name, merge by union of event ids (ADR-0039). Any copy can be merged into any other, in any order, any number of times.
- Pairing (ADR-0050): a code of four digits and three words, also as a QR code, good once for two minutes; CPace; then a sealed transfer through the relay or directly between the devices (`adapters/pairing`, `createTransfer`).
- The browser's own vault in IndexedDB, sealed with a key derived from the device key that cannot be exported (`local-vault.ts`, `device-key.ts`).

What blocks an easy use: pairing needs a vault connected to a place (folder or account) and unlocked by a password; the vault key moves once and the exchange stops with the screen.

## Goals / Non-Goals

**Goals:**

- From two devices with no set-up to two devices with the same boards in under 30 seconds and three presses, without typing.
- Nothing to remember and nothing to decide for the common case.
- Convergence through any device that meets the others.
- Honest states: what is waiting, and which device to open.

**Non-Goals:**

- Live co-editing between the devices of a person (the board room already does it when the same board is open).
- Protection against a person who holds an unlocked device of the chain.

## The screens

Press the shield, or the quiet line after the first board:

```
 Laptop                                     Phone (camera, then the page opens)
+--------------------------------------+   +---------------------------+
| My devices                           |   | Link this phone with      |
|                                      |   | "MacBook - Chrome"?       |
|   +--------+   Scan this with your   |   |                           |
|   | QR     |   phone's camera        |   |  fox - piano              |
|   +--------+                         |   |  Same picture on both?    |
|   No camera? 4821 orange piano taxi  |   |                           |
|                                      |   |        [ Link ]           |
|   Scan a code instead  Other ways v  |   +---------------------------+
+--------------------------------------+
        |  the phone pressed Link
        v
+--------------------------------------+   +---------------------------+
| "iPhone - Safari" wants to join      |   | Linked.                   |
|  fox - piano        [ Add ]  Refuse  |   | 14 boards are here too.   |
+--------------------------------------+   +---------------------------+

Later, the same sheet:

   (MacBook) ------- (iPhone) ------- (Office PC)
   this device       Up to date       3 changes waiting:
                     12:03            open RetroBoard there
   [ Link a device ]
```

Three presses: open the sheet, Link, Add. The phone sheet offers both directions too ("Show a code", "Scan a code"), and the result is the same.

## Decisions

### 1. Linking is symmetric; a chain appears with the first link

Nobody creates a chain. When two devices link:

| Showing device | Scanning device | Result |
|---|---|---|
| no chain | no chain | a chain is made by the showing device; both libraries are united |
| chain | no chain | the scanning device joins it |
| no chain | chain | the showing device joins it |
| same chain | same chain | "Already linked", and they sync |
| chain A | chain B | the scanning device asks once: join A with everything here (B keeps its other devices), or cancel |

Alternative: one device has the data and the other receives it, as today. Rejected: people do not know which device "has the vault", and a wrong choice looks like a loss.

### 2. The chain key is the vault key, without a password

The chain is a vault whose master key (random, 256 bits) is wrapped by the device key of each device instead of a password. A device with a vault in a folder or an account keeps its key: the chain uses the same one, so both paths carry the same objects.

When a person later adds a place (folder, account, server, file), the password and the recovery key are asked exactly as today, because the copy then leaves the devices. Alternative: keep the password for everybody. Rejected: it is the first reason people stop, and it protects a copy that does not exist yet.

### 3. Post-quantum from the first message

| Step | Protection |
|---|---|
| Linking, QR code or typed code | CPace authenticates the code, then a hybrid key agreement (X25519 and ML-KEM-1024, ADR-0048) inside that channel; the vault key travels only under the hybrid key. The QR code adds a random secret of 256 bits to the key schedule |
| Members and removals | signed with the hybrid profile (Ed25519 and ML-DSA-65, ADR-0053) |
| New key after a removal | sealed for each member to its hybrid public key (X25519 and ML-KEM-1024) |
| Exchange through the relay or directly | each object sealed with AES-256-GCM under keys of 256 bits before it reaches the transport, so the classical handshake of a direct channel protects nothing by itself |
| Kept on a device and in other places | the vault format of version 2, 256-bit keys |
| Meeting room id | HMAC of a 256-bit subkey |

The CPace transcript alone must never be enough to recover the vault key: this is the requirement appended to ADR-0050, and a recording-relay test shows it for an attacker who breaks every classical part. A vault of version 1 is upgraded before it joins a chain. Alternative: accept older devices with classical keys and upgrade later. Rejected: a recording made on that day could be opened one day.

Both devices show the same two words with pictures, derived from the session key, and the showing device must press Add. A QR code can be photographed in a meeting room: without that press, the first to scan would receive every board. Alternative: no confirmation, as fast as possible. Rejected for that reason.

### 4. Devices meet in a room that changes every day

- Room id: HMAC-SHA-256 of a subkey of the chain key over `retroboard/chain/v1/<UTC day>`. Around midnight a device is in both rooms for ten minutes.
- A device joins when the page is visible, the chain has at least two devices and the network is there; it leaves 30 seconds after the page is hidden.
- On arrival each device sends a sealed digest of what it holds. Different digests start the transfer of today in both directions, by the direct channel when it opens and through the relay otherwise. A local change sends a new digest, at most every 5 seconds. Equal digests send nothing: no periodic poll.
- Order: devices and keys, library, preferences, teams, then the streams of boards kept offline or opened, so that the first useful result is quick and a large library costs little.
- Every segment received is kept and offered to the next device met. This is the chain.

### 5. Who has what

Each manifest already says what a device wrote. It gains what the device has received from the others (a version vector). Any device can then say "Office PC lacks 3 changes", without asking it. The state is known as of the last meeting, and the words say so.

### 6. Members, removal and change of key

- Each device has an identity key pair made on the device. The members are a signed list in the vault: name, kind, key, added by, added at. The limit is 10 devices.
- Removing a device makes a new chain key (a new epoch), sealed for each remaining member. New objects use it; older ones stay readable with the older keys, which members keep.
- A member that was away still knocks at the room of the old epoch. Members of the new one answer there with one message: the new key sealed for that member, or the signed removal for the removed one. No other data goes through an old room.
- Two removals at the same time: both apply, and the epoch with the higher number, then the higher device id, goes on.
- With a folder or an account connected, the new key must be wrapped again there, so the password is asked at that moment.

The removed device keeps what it already holds, and the links of its boards still open those boards. The dialog says so, and offers "Move the team to a fresh link" for a lost device.

### 7. Losing everything

With no copy outside the devices, a chain is as safe as its last device. Browsers on a phone may delete the data of a site not used for a while. After the first link, one line says it once and offers "Save a backup file" (the existing vault file). The sheet keeps a quiet "No backup outside your devices" while that is true. It is never a dialog.

## Where each piece lives

| Piece | Layer | Notes |
|---|---|---|
| `Chain`, `ChainDevice`, `ChainEpoch`, rules of joining, removal and limits | `packages/application` (storage) | Pure, next to the vault use cases |
| Meeting room id, key for an epoch, two words of a session | `packages/crypto` | Fixed vectors |
| Received vector in the manifest, digest | `packages/sync` (vault) | Older manifests without it still read |
| `ChainRoomPort`: join, leave, send, direct channel | port in `packages/application`, adapter `apps/web/app/adapters/chain` | Built on `pairing-channel.ts` |
| Meeting use case: visible, arrive, digest, transfer, next | `packages/application` | Tested with a fake clock and a fake room |
| Sheet, chain picture, states | `apps/web` | Lazy; the shield loads the meeting code only when a chain exists |

## Security and privacy note

- The relay sees that some devices meet in a room whose id changes every day, how many, when, and the size of sealed frames. It learns no name, key, title or count of boards, and cannot link two days. It stores nothing. The privacy page will say it.
- A direct channel shows the network address of a device to the other devices of the same person, as on a board today.
- An unlocked browser profile of any member opens everything, as it already opens the local boards. "Stay unlocked" does not apply to a chain without a password, and the sheet says that the device is protected by its own lock.
- Reading the QR code is not enough to join: the press on the showing device is required, and the code is burnt after one attempt or two minutes.
- The hybrid combiner of ADR-0048 still waits for its independent review (`docs/owner-checks.md`). The chain is built on it from the start; the words of the site claim no more than that review allows.

## Risks / Trade-offs

- [Two devices never open together] -> states name the device to open; "Other ways" gives a folder or an account; a third device carries changes.
- [The camera of an iPhone opens Safari, not the installed application, which has its own storage] -> the installed application offers "Scan a code" where the browser can read one and the typed code elsewhere; the sheet names where it runs.
- [A person links a shared computer] -> the confirmation names both devices; "Leave" on the device removes the key and, if asked, the boards.
- [More rooms on the free plan] -> nothing for people without a chain, no poll, leaving when hidden; task 1.2 measures it and stops the change if it does not fit.
- [JavaScript budget nearly used] -> sheet, meeting and key change are lazy chunks; the first load of a board gains less than 1 kB.
- [Union can bring back a deleted board] -> deletions travel as they do in the vault today; a test covers a device that was away for a month.

## Migration Plan

1. Groups 2 to 4 ship behind a flag that is off. A vault in a folder or an account is untouched.
2. Turning the flag on replaces the order of the sheet; the old "Another device of mine" disappears in the same release, so that two versions never live together.
3. A device with the older version that scans the new code is told to update; nothing is written.
4. Rollback: the flag off stops the meetings; every device keeps its complete copy.

## Open Questions

None blocks the start. Three product defaults were chosen and can be changed cheaply: a press on both devices, 10 devices at most, and sync on every screen while the page is visible.
