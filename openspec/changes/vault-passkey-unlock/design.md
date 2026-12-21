# Design

## Where each piece lives

| Piece | Layer | Notes |
|---|---|---|
| `PasskeyWrap` entry type, HKDF of the PRF output, wrap and unwrap of the master key | `packages/crypto` | Pure, WebCrypto only through the existing crypto port; fixed test vectors. |
| `PasskeyPort` (`isAvailable`, `create(vaultLabel, salt)`, `derive(credentialIds, salt)`) | `packages/application` (port) | The unlock use case tries the port first, then the password. |
| WebAuthn adapter | `apps/web/app/adapters/passkey/` | `navigator.credentials.create/get` with `extensions: { prf: { eval: { first: salt } } }`. |
| Forms (username field, `autocomplete`, `passwordrules`) | `apps/web/app/components` | `SyncSettings.vue`, unlock prompt, `PasscodeDialog.vue`, `PasscodeField.vue`. |

## 1. Password managers

Password managers pair a password with the nearest field whose `autocomplete` is `username`. Without one, Apple Passwords saves the entry under the site with no user name, and every RetroBoard secret (vault password, board passcodes) lands in the same unlabelled pile.

- The vault form gets `<input autocomplete="username" readonly>` holding the vault label. When the label is already known it is visually hidden (the shared `.sr-only` utility, no inline style) but stays in the form so the manager reads it.
- New password: `autocomplete="new-password"` and `passwordrules="minlength: 12; required: lower; required: upper; required: digit;"` (Safari reads it; others ignore it harmlessly). The floor stays enforced by our own validation.
- The vault label is local data in the sealed preferences; it is never sent anywhere but the person's own password manager, through the browser.
- Board passcode forms use `RetroBoard board - <title>` as their username so they are distinct entries.

## 2. Passkey wrap

Flow at creation (vault unlocked):

1. `salt = random(32)`; `navigator.credentials.create` with `rp.id` = current host, `user.id = random(16)`, `user.name` = vault label, `residentKey: required`, `userVerification: required`, `extensions.prf.eval.first = salt`.
2. If the result has no PRF output (some authenticators return it only on `get`), call `get` once with the new credential id.
3. `kek = HKDF-SHA-256(prf, salt, "retroboard/vault/passkey/v1")`; `wrap = AES-GCM(kek, masterKey)` with the vault id as associated data.
4. Add `{ kind: "passkey", credentialId, salt, wrap, createdAt }` to `info.json`. Up to 8 passkey wraps per vault (one per manager or device family).

Unlock: `get` with `allowCredentials` = the stored ids and the per-credential PRF salts (`evalByCredential`), `userVerification: required`. Success unwraps the master key; cancel or failure shows the password field without an error tone.

No server verifies anything: the PRF output is the secret. A forged assertion without the authenticator cannot produce it.

Removing a passkey deletes its wrap from `info.json`; it does not delete the passkey from the manager (the browser offers no call for that), and the settings say so with a pointer to the platform's password settings.

`largeBlob` was considered to carry the master key on the passkey itself. Rejected: support is uneven across platforms and managers, and PRF gives the same result with nothing stored on the authenticator.

## 3. New device

The passkey wrap sits in `info.json`, which every path already delivers (folder, `.rbv`, pairing, rendezvous). The unlock prompt on a new device offers the passkey first when the browser reports `prf` support. If the manager did not sync the passkey, the browser shows no credential and the password field remains.

## Feature detection

`PublicKeyCredential` present, `PublicKeyCredential.getClientCapabilities?.()` reports `extension:prf` when available; otherwise the option is offered and a creation that returns no PRF output is rolled back with a plain message ("This device cannot unlock the vault this way"). Never by user agent.

## Security and privacy note

The relay sees nothing new (no traffic). The target sees one more wrap in `info.json`: a credential id, a salt and a ciphertext. A credential id is a random identifier of the passkey; it links the vault to a passkey but reveals no identity. Anyone who can use the person's unlocked password manager and pass Face ID can unlock the vault, which is the same trust the person already gives that manager for other sites; the guide says so. The password and recovery key stay required, so losing the passkey never loses the vault. The vault label goes only to the person's password manager.

## Decisions that need the owner

1. Wording of the button per platform ("Face ID", "fingerprint", "device PIN") or one neutral wording ("Unlock with a passkey").
2. Whether a passkey unlock should also turn on "Stay unlocked on this device" by default (current proposal: no).
3. The cap of 8 passkey wraps per vault.
