# Tasks

## 1. Password managers understand the vault password

- [ ] 1.1 Vault label in the sealed preferences (default from the profile name, editable), a username field with `autocomplete="username"` on every vault password form (create, change, unlock), `passwordrules` on new password fields; verify unit tests of the label default and e2e that the form exposes a username field and the attributes, axe, fr and en keys
- [ ] 1.2 Board passcode forms (`PasscodeDialog.vue`, `PasscodeField.vue`) get a distinct username `RetroBoard board - <title>`; verify e2e of the attributes and that no form shares the vault username

## 2. Unlock with a passkey

- [ ] 2.1 ADR with `pnpm adr:new` (passkey PRF as an optional third wrap, amends ADR-0039 keys), `PasskeyWrap` type, HKDF and wrap in `packages/crypto`; verify unit tests with fixed vectors, wrong salt, wrong vault id as associated data, and `pnpm adr:check`
- [ ] 2.2 `PasskeyPort` and the unlock use case (passkey first, password fallback, cap of 8 wraps, no removal of the password wrap); verify application unit tests with a fake port (success, cancel, no PRF output, unknown credential)
- [ ] 2.3 WebAuthn adapter and Preferences > Sync controls (add, list, remove with the platform pointer), unlock prompt; check `Permissions-Policy` in `apps/relay/src/core/headers.ts` allows `publickey-credentials-*` on self; verify e2e with a Chromium virtual authenticator that supports PRF (add, lock, unlock without typing, remove), axe, CSP guard, fr and en keys

## 3. New device and docs

- [ ] 3.1 Unlock on a second context that receives `info.json` by `.rbv` import, with the same virtual authenticator credential; verify e2e
- [ ] 3.2 Guide chapter `sync.md` (fr, en) with the manifest, privacy page sentence, `docs/owner-checks.md` (iPhone iCloud Keychain, Android Google Password Manager, macOS Safari, Windows Hello, a third-party manager, a self-hosted domain); verify `pnpm docs:tour && pnpm docs:guide` and `pnpm docs:check`
