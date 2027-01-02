# Tasks

The interface leads: group 1 is accepted by the owner before the engine is touched. Groups 2 to 4 ship behind one flag, off until group 4 is done, so that nobody sees a link that does not last.

## 1. See it, and prove it fits

- [ ] 1.1 Clickable prototype of the five screens (offer, code, confirmation, chain, something waiting) at 360 px and on a laptop, light and dark, with the final words in fr and en; verify the owner's acceptance, written in this file
- [ ] 1.2 Spike and ADR (`pnpm adr:new`): a chain room over the existing room protocol, with measured messages per minute and connection time for 2 and 4 devices, idle and editing; stop and report if the free plan does not hold it; verify `pnpm adr:check`, the relay contract tests and the figures in the ADR
- [ ] 1.3 ADR "A chain of devices has no password" (what protects it, what the password protects); verify `pnpm adr:check`

## 2. Link in three presses

- [ ] 2.1 A vault without a password, its key sealed by the device; the password asked when a place is added; verify unit tests and an e2e that adds a folder to a chain
- [ ] 2.2 `Chain` in the application layer: the five cases of linking, the signed member list, the limit of 10; verify unit tests, one per row of the table of decision 1
- [ ] 2.3 Crypto: hybrid key agreement inside the pairing for both codes, 256-bit secret of the QR code in the key schedule, two words of a session, no classical path; verify unit tests with fixed vectors, and a recording-relay test where an attacker who knows every classical secret still finds no key
- [ ] 2.4 Sheet "My devices": QR code at once, typed code, "Scan a code", "Other ways" folded; the old pairing entry removed; fr and en; verify e2e (three presses, no typing, under 30 s), axe, 360 px and the lengthened pseudo-locale
- [ ] 2.5 Link and Add confirmations with the two words and pictures, refusal, expiry, "Already linked", joining from another chain; verify e2e, one per outcome

## 3. Offered where it is missed

- [ ] 3.1 One entry, same name and first screen, in the library, the empty library, the recent boards, the profile, the toolbar of a board and of a poker room; verify e2e, one per entry, and axe
- [ ] 3.2 The quiet line after the first board and the line about a backup; verify e2e (shown once, never during a phase)

## 4. The chain syncs by itself

- [ ] 4.1 Daily room id, received vector in the manifest and digest; older manifests still read; verify fixed vectors and unit tests with a manifest of the current release
- [ ] 4.2 Meeting use case: arrive, compare, transfer both ways, pass on, leave when hidden, day change; verify application tests with a fake clock and three fake devices, two of which never meet
- [ ] 4.3 Adapter on the pairing channel, direct first and relay as fallback, lazy chunk; verify e2e with two browser contexts: an edit on one appears on the other with no screen open, and `pnpm size`
- [ ] 4.4 The picture of the chain: automatic names, rename, states in words, what is waiting and where; the shield says the same; verify component tests, axe and screenshots in every theme, light and dark

## 5. Remove and leave

- [ ] 5.1 Change of key on removal, sealed to the hybrid key of each member and signed with the hybrid profile, members that were away, two removals at once; verify application tests with an away member, a removed member and concurrent removals
- [ ] 5.2 "Remove" and "Leave this chain" with their plain words, and "Move the team to a fresh link" offered for a lost device; verify e2e: the removed device receives nothing more and says so, the others keep syncing
- [ ] 5.3 A connected place follows the change of key (password asked); verify integration test on the memory target

## 6. Say it

- [ ] 6.1 User guide chapter `sync` rewritten around the chain (fr, en) with new pictures, tour manifest; verify `pnpm docs:tour && pnpm docs:guide`, `pnpm docs:check`
- [ ] 6.2 Privacy page (what the relay sees), `docs/architecture.md`, owner check for the review of the key change; verify `pnpm verify`
- [ ] 6.3 Flag removed, a device away for a month and a library of 200 boards tested; verify e2e and the nightly on Firefox and WebKit
