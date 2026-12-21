# Proposal

## Why

Captain's intent (2026-12-21): "make encryption user friendly, even on phones ... for passwords, use Apple password integration".

What already works (archived `user-drive-storage`, `sync-ux`, specs `storage-vault` and `user-storage`):

- A vault has a random master key wrapped twice: by a 12+ character password through Argon2id, and by a recovery key.
- The password fields already carry `autocomplete="new-password"` / `current-password"` (`SyncSettings.vue`), so a password manager may offer to save them.
- "Stay unlocked on this device" is an explicit opt-in; otherwise the vault password is typed on every unlock.

What hurts, mostly on a phone:

- Typing a 12+ character password on a phone keyboard at every unlock. Argon2id on a phone also takes a noticeable moment.
- The password form has no username field, so iCloud Keychain (Apple Passwords), Google Password Manager and others save an entry with an empty or guessed username, under the site name only. A person with two vaults, or a board passcode saved on the same site, gets a confusing list and the wrong suggestion.
- A new device needs the password (or the recovery key, or pairing) even though the person's password manager already syncs secrets between their own devices.

The platform already solves this without any server of ours: passkeys. A passkey is created by the browser for our origin, stored and synced by the person's own password manager (iCloud Keychain on Apple devices, Google Password Manager on Android and Chrome, or a third-party manager), and unlocked with Face ID, Touch ID or the device PIN. The WebAuthn `prf` extension returns a secret that only that passkey can produce, which can wrap the vault master key exactly like the password does today. No relying-party server is needed for this use: the browser checks the origin, and we never verify an assertion on a server because the secret itself is the proof.

## What Changes

Three task groups.

1. **Password managers understand the vault password.** Every vault password form gets a username field the password manager can read (visually hidden when the vault already has a name, shown read-only otherwise) holding a stable, human-readable vault label such as `RetroBoard vault - Moncef` (the label is chosen by the person and stays on the device; it is not the vault id). New password fields carry `autocomplete="new-password"` and a `passwordrules` attribute so Apple's strong-password generator proposes a password that meets the 12-character floor. The recovery key gets its own field with `autocomplete="off"` and a "Save in my password manager" hint with copy, because some managers store notes. Board passcodes (`PasscodeDialog.vue`, `PasscodeField.vue`) get a distinct username (`RetroBoard board - <title>`) so they never collide with the vault entry.
2. **Unlock with a passkey (Face ID, Touch ID, PIN).** After a vault is unlocked, Preferences > Sync offers "Unlock with Face ID / fingerprint / device PIN" (wording follows the platform, chosen by feature detection, never by user agent) when `PublicKeyCredential` and the `prf` extension are available. Creating it registers a passkey for our origin and adds a third wrap of the master key, keyed by the PRF output, in `info.json` beside the password and recovery wraps. Unlock then asks for the passkey first and falls back to the password. A passkey can be removed; removing the last way to unlock (password) is impossible. The password and recovery key stay mandatory: a passkey is a convenience, never the only key.
3. **A new device unlocks with the synced passkey.** When the person's password manager syncs the passkey (iCloud Keychain, Google Password Manager), a new device that reaches the vault's `info.json` (folder, `.rbv` file, pairing, or the own-devices path of `vault-device-rendezvous`) unlocks it with Face ID instead of the password. The vault data still travels by those paths; the passkey moves only the ability to unlock.

Out of scope: any WebAuthn server, account, login or assertion check on our side; passkeys as an identity for boards or rooms; replacing the board link fragment key or board passcodes by passkeys (a board is shared with other people, a passkey is personal); the WebAuthn `largeBlob` extension (support too uneven, see design); a native app; storing the vault password in our storage.

Bounded contexts: Profile (vault unlock and settings), the crypto package (key wrapping), the web app (forms). Relay traffic: none.

Collisions with hard rules: none. WebAuthn is a browser API, the relying party id is our own domain, no third-party origin, no script, no CSP change. The `Permissions-Policy` default (`publickey-credentials-create` and `-get` on `self`) already allows it; the design checks the header set in `apps/relay/src/core/headers.ts`. Self-hosted copies get passkeys bound to their own domain, so a passkey created on one deployment does not unlock a vault opened on another (stated in the guide).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `storage-vault`: a third, optional wrap of the master key by a passkey PRF secret.
- `user-storage`: password-manager-friendly forms, passkey unlock and its settings.

## Impact

- Crypto: `packages/crypto` gets an HKDF of the PRF output into a wrapping key and the wrap entry type (pure, testable with fixed vectors).
- Application: unlock use case accepts a `PasskeyPort` (create, get PRF) and tries it before the password.
- Web: `apps/web/app/adapters/passkey/` (WebAuthn adapter), `SyncSettings.vue`, the unlock prompt, `PasscodeDialog.vue`, `PasscodeField.vue`, i18n fr and en, guide chapter `sync.md`, privacy page.
- Docs: new ADR (passkey PRF as an optional key wrap, amends the "Keys and password" section of ADR-0039 without rewriting it), `docs/owner-checks.md` (iPhone with iCloud Keychain, Android with Google Password Manager, macOS Safari, Windows Hello, a third-party manager).
- Open input: the captain's screenshots are not available yet; they may change the wording and the placement in the unlock prompt.
