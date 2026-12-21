# Tasks

## 1. One stable file, one tap to update

- [ ] 1.1 Stable `.rbv` file name from the vault label (safe ASCII, at most 64 characters) and the export watermark in `packages/sync`; verify unit tests of the name rules and of `isNewerThanLastFile` over manifests
- [ ] 1.2 Shield hint state "Changes not yet in your file" and the one-tap share export, never during a running phase, i18n fr and en; verify e2e with the share sheet stubbed (hint appears after an edit, clears after an export, absent with a connected folder or during a phase), axe

## 2. Open the latest file quickly

- [ ] 2.1 "Open your latest vault file" entry on the board list under the hint conditions, reusing the existing import; verify e2e (import of an older and a newer file, nothing lost)
- [ ] 2.2 `file_handlers` in the manifest and the `launchQueue` adapter (feature-detected); verify unit test of the adapter with a stubbed `launchQueue`, a manifest test, and the CSP guard

## 3. Say it straight

- [ ] 3.1 iOS wording in `SyncSheet.vue` by feature detection (file path first, why not iCloud directly, the alternatives), i18n fr and en; verify unit tests of the chooser and the pseudo-locale overflow check
- [ ] 3.2 Guide chapter `sync.md` (fr, en) with the manifest, `docs/owner-checks.md` (iPhone replace in iCloud Drive and version history, open from Files; installed desktop app opens a `.rbv`); verify `pnpm docs:tour && pnpm docs:guide` and `pnpm docs:check`
