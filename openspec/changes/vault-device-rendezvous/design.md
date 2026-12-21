# Design

## Where each piece lives

| Piece | Layer | Notes |
|---|---|---|
| `rendezvousRoomId(vaultKey, utcDay)` = HMAC-SHA-256(vaultKey-derived subkey, "retroboard/rendezvous/v1/" + day), encoded like a room id | `packages/crypto` | Pure, fixed vectors. A subkey, never the vault key itself. |
| Rendezvous use case: join when visible and unlocked, leave when hidden, announce, compare, request | `packages/application` | Ports: the existing relay transport port and the local target. |
| Segment exchange | `packages/sync` | Reuses the pairing data path of `sync-ux` group 5. |
| Status and switch | `apps/web` | `stores/vault.ts`, shield, settings. |

## 1. Meeting room

- Room id changes at 00:00 UTC; around midnight a device joins both ids for 10 minutes so two devices on either side of the change still meet.
- Every frame is sealed with a key derived from the vault key, so the relay forwards opaque bytes like any board room.
- Peer cap: 8 devices per room. A device that cannot open a frame (another vault colliding, which needs an HMAC collision) is ignored.
- Spike: does the current room protocol accept a room that is not a board (the room kind lives inside the encrypted log, `room-access`, so the relay should not care), and do the budgets of `packages/protocol/src/budgets.ts` hold? If a new frame type is needed, the protocol spec, its tests and an ADR come in task 1.1.

## 2. Exchange

1. On join and every 60 s while idle: send a sealed digest of the device's manifests.
2. A peer with a different digest asks for the manifest list and requests the missing segment names.
3. Segments go over the WebRTC data channel if it opens (as the board mesh does), else through the relay in frames within the room budget.
4. Order: `info.json` merge, library, preferences and workspaces, then board streams of boards opened or flagged offline (`Lazy board events` stays true).
5. Received segments are written to the local target and, if one is connected, pushed to it by the normal engine.

Budget numbers to check in the spike: idle digest 1 per minute per device; after an edit one batch per 5 s at most; a batch of segments uses relay frames only when WebRTC fails.

## 3. Product

- Status words: "Synced with your other device 12:03" (or the device count).
- Sheet: after a pairing, a line says devices sync when open at the same time; no new path to choose.
- Per-device switch "Sync with my other devices when they are open" (on by default after a pairing; the owner decides).

## Security and privacy note

The relay sees a room id that changes every day, the number of devices in it, frame sizes and timing. It cannot link a room to a person or to the previous day's room without the vault key, and it never sees a key or plaintext. It stores nothing. A stolen device that keeps the vault unlocked can join, the same as it can read the local copy; "Disconnect and forget" also stops the rendezvous.

## Decisions that need the owner

1. Default of the switch after pairing (proposal: on).
2. Whether a phone should join only on the board list and Preferences screens, or on every screen (proposal: every screen while visible).
