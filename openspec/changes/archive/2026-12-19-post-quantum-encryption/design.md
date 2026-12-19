# Design

Source of the facts: `packages/crypto/src` (`primitives.ts`, `curves.ts`, `room.ts`, `kdf.ts`, `vault.ts`, `ballot.ts`, `poker.ts`, `recovery.ts`), `packages/protocol/src/envelope.ts`, `packages/domain/src/access/keyring.ts`, `packages/application/src/events/signed.ts`, `apps/web/app/transport/{encrypted,room-move}.ts`, `apps/web/app/utils/join-code.ts`, `apps/web/app/adapters/{signing,device-key,passcode-vault}.ts`, `packages/sync/src/vault/{file,info}.ts`, `packages/exporters/src/report-encrypted.ts`, ADR-0004, 0029, 0035, 0037, 0039, 0041. Numbers marked **[measure]** are estimates that task 1.2 replaces by a measured value before any decision rests on them.

## 1. Threat model: harvest now, decrypt later

Adversaries who can record without breaking anything today: the relay operator, Cloudflare, anyone on the path, the owner of a cloud drive holding a `.rbv` file, whoever archives a shared `.retro` file or a link pasted in a chat. A cryptographically relevant quantum computer (CRQC) later breaks X25519 and Ed25519 (Shor) and halves symmetric key strength (Grover).

What a recording contains and what it needs:

1. **Envelopes (`ct`)** need the content key, derived from the room key in the link. The relay never sees the link. A recording of envelopes alone is useless unless the key leaks or is *handed off* through something recorded. Symmetric strength is the only question: 128-bit room keys give about 2^64 Grover iterations (deep serial work, not practical, but below the 256-bit margin the owner wants).
2. **Hand-offs** (join by code, move to a fresh link) put the link **inside a recorded X25519 ciphertext**. This is the real hole: break X25519 later, read the link, read every recorded envelope of that board. **Ranked first.**
3. **Sealed ballots and poker cards** are sealed to X25519 keys inside already-encrypted envelopes; a later holder of the link plus a CRQC reads individual votes. **Ranked second** (the link is also needed).
4. **Signatures** do not decrypt anything. A CRQC with a board's facilitator public key (it is in the genesis) can forge facilitator events on a board that still accepts them, or rewrite a saved board that is verified later. This is "forge later", not "decrypt later". **Ranked third**, still in scope (group 2).
5. **Vault files** hold only symmetric objects. They fall to nothing but password or recovery-key guessing; a 160-bit recovery wrap is the one weak spot; pairing, when built, would be the hole. **Ranked fourth.**
6. **Transport.** TLS between browser and Cloudflare already negotiates hybrid `X25519MLKEM768` in current Chrome, Edge, Firefox and Safari (Cloudflare's PQC support page lists Chrome 131, Firefox 132 and Safari 26 as the first versions that offer it by default). WebRTC DTLS is classical, but the data channel carries only the sealed envelopes of (1). Board confidentiality therefore does not depend on transport, which is what makes the claim in this change defensible: transport is defence in depth that the repository proves and documents but does not control.

Out of the model: a participant who holds the link already reads the board; a compromised browser; a quantum adversary who is *live* inside the 10-minute join window and can also pass the safety-number check (interactive, so Shor offers it nothing beyond what a classical man-in-the-middle has today).

## 2. Parameter choices ("strongest without degradation")

The rule used for every row: take the strongest parameter set whose measured cost on a throttled phone stays inside the no-degradation contract (section 9); where the strongest fails the gate for a *high-frequency* operation, use the next one for that operation only and say so here.

| Use | Choice | Why this and not stronger or weaker |
| --- | --- | --- |
| Key establishment | **X25519 + ML-KEM-1024** (hybrid). Public bundle 1,600 bytes of keys plus a 2-byte header; ciphertext 1,600 bytes | ML-KEM-1024 is NIST category 5 (CNSA 2.0 level). The KEM is used only at hand-offs, ballots and cards: tens per board, not per event, so the extra 500 bytes over ML-KEM-768 and the roughly 1.5x time cost [measure] buy margin where it is cheap. Fallback documented in the ADR if the phone gate fails: ML-KEM-768 + X25519 as suite `pq1-768`, a different id, chosen at build time, never switched at run time |
| Event signatures (group 2) | **Ed25519 + ML-DSA-65**. Signature 64 + 3,309 bytes, public key 32 + 1,952 | Events are the high-frequency operation: every note, move, vote. ML-DSA-87 (4,627-byte signature) doubles the per-event overhead and the verify time of a joiner folding thousands of events [measure] |
| Root signatures (group 2) | **Ed25519 + ML-DSA-87**. Signature 64 + 4,627 bytes, public key 32 + 2,592 | Genesis facilitator key, snapshots, role changes, move hand-off, vault identity: rare, long-lived, and the keys whose forgery would let someone steer a board, so they get the top level |
| Symmetric cipher | **AES-256-GCM**, kept | 256-bit keys everywhere new; native and hardware-accelerated; a 12-byte random nonce is allowed only under a key that sees fewer than 2^32 messages (a board key stays far below it); vault objects keep the counter nonce under a per-object key. XChaCha20-Poly1305 would need `@noble/ciphers` for no gain |
| Hash and KDF | **SHA-384** for HKDF, transcripts, key ids and header hashes; HMAC-SHA-256 stays where it only keys a name (the vault stream id, a PRF, not a collision risk) | WebCrypto does SHA-384 natively, so no cost. SHA-256's quantum collision cost is still beyond reach; the owner asked for 384 or better and it is free |
| Room and facilitator secret in the link | **256 bits** (43 characters) | Removes the Grover discount; reverses the key-size half of ADR-0029 for new boards. Link grows from 48 to 65 characters (participant) and from 69 to 108 (facilitator); a QR code of a participant link stays at a low version [measure]. The join code and the "Share" flows keep the typing cost low |
| Password KDF | **Argon2id**, kept (vault); room passcode of a `q` board moves from PBKDF2-600k to Argon2id in the existing worker if the phone gate allows, otherwise stays PBKDF2 and says so | Memory-hard, not helped by Grover beyond the square-root of guesses; the length rule (12 characters) stays |
| Recovery key | **256 bits** for new vaults (52 base32 characters in groups of four, with the existing check characters); 160-bit keys keep working | A file in a cloud drive is the textbook "store now" target; QR is the primary route, typing is the fallback |

### Why not ML-KEM or ML-DSA alone, and why not Falcon or SLH-DSA

Hybrid is the rule because ML-KEM and ML-DSA are young: if a flaw is found in either, X25519 or Ed25519 still holds, and if a quantum computer arrives, the lattice half holds. Falcon (FN-DSA) needs constant-time floating point that pure JavaScript cannot promise; SLH-DSA signatures are 8 to 30 KB. Neither is considered.

## 3. The hybrid KEM construction

Primitives come from `@noble/post-quantum` (ML-KEM-1024, ML-DSA-65 and -87) and from `@noble/curves` (X25519, already used). The combiner is ours and is the one new construction in the change, so it is small and specified here, and it is reviewed (section 11).

```
Keys from one 32-byte root seed R:
  x_seed  = HKDF-SHA-384(R, "", "rb/kem/pq1/x25519", 32)
  m_seed  = HKDF-SHA-384(R, "", "rb/kem/pq1/mlkem1024", 64)      // ML-KEM d || z
  bundle  = 0x02 | suite(1) | x25519_pk(32) | mlkem_ek(1568)       // 1602 bytes
  key id  = base64url(SHA-384(bundle)[0..32])                       // 43 chars, a Key in the protocol

Seal to bundle B (anonymous, like today's sealTo):
  (x_eph_sk, x_eph_pk) = X25519 keygen
  ss_x           = X25519(x_eph_sk, B.x25519_pk)       // reject all-zero, as today
  (ct_m, ss_m)   = ML-KEM-1024.Encaps(B.mlkem_ek)
  transcript     = SHA-384("rb/kem/pq1/v1" | x_eph_pk | B.x25519_pk | ct_m | B.mlkem_ek)
  key            = HKDF-SHA-384(ikm = ss_m | ss_x, salt = transcript, info = "rb/seal/pq1|" + purpose, 32)
  blob           = 0x02 | suite | x_eph_pk(32) | ct_m(1568) | nonce(12) | AES-256-GCM(key, plaintext, aad = suite | purpose | caller aad) | tag(16)
```

Properties relied on: the shared secrets enter the key together, so both halves must be broken to recover it; both public keys and both ciphertexts are in the transcript, which binds the key to this exchange (the reasoning of the X-Wing and "hybrid KEM combiner" literature, extended to ML-KEM-1024); ML-KEM's implicit rejection makes a corrupted ciphertext derive an unrelated key, so opening fails at the AEAD tag, never with a distinguishable error. The old `sealTo` stays as it is for old boards; the blob has a different leading byte and, more importantly, **is chosen by the recipient's key, not sniffed**: an old key is 32 bytes, a bundle is 1,602 bytes with a version byte.

Where each use lands (the `purpose` label binds the blob to its role, in addition to the existing AAD of each caller): `rb/join/handoff`, `rb/room-moved`, `rb/ballot`, `rb/poker/card`.

## 4. Where each piece lives

| Piece | Layer | Notes |
| --- | --- | --- |
| Suite registry, hybrid KEM, HKDF-SHA-384, seeds, self-test, (group 2) hybrid signature | `packages/crypto` (new `suite.ts`, `kem.ts`, `sig.ts`; `curves.ts` pattern for backends) | Pure functions over bytes; the post-quantum code is imported lazily from one module so the entry chunk is unchanged |
| `q=` link syntax, floor flag, `signingRoom` unchanged | `packages/domain` access (`keyring.ts`) | Pure parse and format, no URL API, as today |
| Key id and bundle in presence; validation limits | `packages/protocol` (`Presence`: optional `kid`, optional `bundle`; join message limits) | Envelope stays version 2; the relay validates the same envelope and sees nothing new. Group 2 adds protocol version 3 |
| Hand-off ports | `packages/application` ports (`SignerPort`/`VerifierPort` stay; add a `SealerPort`/`OpenerPort` pair for hybrid hand-offs so use cases do not import crypto) | Dependency rule kept: application depends on ports only |
| Session hybrid key, join, move, ballot, poker adapters | `apps/web/app/adapters` and `apps/web/app/transport` | Replace direct calls to `sealTo` with the port on `q` boards |
| Indicator, feature section, security page, i18n | `apps/web` (`EncryptionBadge.vue`, landing sections, `pages/security.vue`), `packages/i18n` | fr and en keys, design tokens only |
| Benchmark and baselines | `quality/pq-benchmark.mjs`, `quality/pq-benchmark.json`, `scripts/check-bundle-size.mjs` | Same pattern as `quality/kdf-benchmark.*` |
| Claims register | `docs/security/post-quantum.md` | Referenced by a unit test and by the security page |

Security and privacy note (relay and third parties): the relay sees the same fields as today (room id, envelope id, clock, ciphertext size and timing). Group 1 changes only the *size* of presence announcements and of a few hand-off envelopes, which reveal that a board is a `q` board to an observer who measures sizes; that is accepted and stated on the security page (it is not secret that the product is post-quantum). Nothing readable, no key and no bundle ever reaches the relay in the clear; the key bundle travels inside a sealed envelope.

## 5. Formats and versioning (crypto agility)

| Format | Today | New | Selector | Old reader on new data |
| --- | --- | --- | --- | --- |
| Board link | `#r=&k=`, `#c=` (128-bit), legacy | `#q=<room 22><key 43>[<secret 43>]` + `&p=1`, `&m=`, `&d=` | the leading field | refuses (unknown field, ADR-0029 pattern) |
| Content key | HKDF-SHA-256, label `rb/content/v1` | HKDF-SHA-384, label `rb/content/v2` | link syntax | n/a (cannot open the link) |
| Envelope | `v:2`, AES-GCM, AAD `2|room|id|hlc` | unchanged in group 1; `v:3` in group 2 if the signature size needs bigger limits | `v` | relay and client refuse unknown `v` |
| Presence key | `xkey` (43 chars, X25519) | `kid` (43 chars) plus `bundle` (about 2.2 KB, once) | field | `xkey` absent: old peers cannot be handed anything on a `q` board, by design |
| Sealed hand-off blob | `ephPub|nonce|ct|tag` | `0x02|suite|...` as in section 3 | recipient key type | n/a |
| Sealed ballot, card | base64url of the old blob | base64url of the new blob | board floor | refuses |
| Signed event | `sig` 86 chars | `sig` (Ed25519 half) and `pq` (keys and ML-DSA-65 signature), `author` = key id with the event prefix, on a `&s=3` link (group 2, ADR-0053) | the link marker `&s=3` | an old client reads a 44-character author as invalid and drops it |
| Vault object | `RBOB`, version 1, cipher 1 | version 2, cipher 1 (AES-256-GCM) and suite byte, SHA-384 header hash (group 3) | header | `readObjectHeader` returns null, the existing refusal |
| `info.json` | `version:1`, `minReader:1`, `cipher` | `version:2`, `minReader:2`, `suite` | `minReader` | "newer version" message already exists in the `.rbv` reader |
| `.rbv` | `RBVF`, version 1 | version 2 only if the layout changes; the objects inside carry the suite | magic and version | `newer-version` error already exists |
| Board file, report | passphrase PBKDF2-SHA-256, JSON payload `{s,v,c,i}` | add `ver`, `kdf`, SHA-512 iterations (group 4) | `ver` | decrypt page for the old version stays in old files; new files need the new page (self-contained) |

Agility drill: a test builds a data set under a fictitious `pq2` id and proves that this build refuses it with the update message, and that the registry is the only place that needs a new row to add a suite.

## 6. Downgrade protection

The floor of a board is the weakest suite it accepts. It comes from the **link** in group 1 (a `q` link is a post-quantum floor for hand-offs), from the **genesis** in group 2 (the signature profile), and can rise by a facilitator-signed `crypto.floor` event (group 5). Rules:

- A floor never falls: the fold keeps the maximum and ignores an event that lowers it.
- A peer that advertises only `xkey` on a `q` board is not sent a hand-off. The facilitator sees "cannot receive the link: update the app" in the participants list. There is no "send it anyway" button.
- The key bundle is checked against its id by hash, so a relay or a peer cannot substitute a bundle; the safety number of a join commits to the SHA-384 of the whole bundle.
- No code path catches a hybrid failure and retries with the classical operation: failures surface as "could not be done securely".
- Attacks left open and stated: the *first* hand-off to a participant whose bundle was never seen depends on the link floor (a `q` link is the proof); a facilitator can lower the protection of a board only by creating a new board, which gets its own link; an attacker who controls the link of an old board can keep using the old syntax, so old boards are labelled as such, never as post-quantum.

## 7. Migration and backward compatibility

- **Existing boards:** untouched. Old links open, old signatures verify, `.retro` and `.rbv` files of earlier versions open. The shield says "Encrypted" and, for a facilitator, offers "Upgrade to post-quantum".
- **Upgrade:** reuses "move to a fresh link" (ADR-0035). The new room has a `q` link, a 256-bit key, the old signing domain and the carried history; events written before the move stay classically signed and the board history says so. Because it needs the people to follow the new link, it is a facilitator action, never automatic.
- **Vaults:** the library entry of a board stores its link; after the upgrade, the entry is re-sealed under the vault suite lazily on the next write. Vault objects are immutable, so old objects stay readable under their header's version; new objects use the new one; `minReader` rises only on an explicit "upgrade this vault" action (group 5).
- **Mixed meetings:** a participant on an old client cannot open a `q` link; they see "invalid link" and the facilitator can still invite them to an old-syntax board. Documented in the guide.
- **Deprecation:** the old hand-off blob and the compact `c=` links stay readable. Creating new `c=` boards stops in group 1 (new boards are `q`); a setting to create old-syntax boards is not offered. Removal of the readers is not planned and would need its own ADR and an export path.
- **Release train:** the claim is made only by builds that contain the suite (guard test). A build with the dependency present but the switch off renders none of the copy.

## 8. Transport

What the repository controls: the HSTS header and the CSP (unchanged), the smoke test, the e2e browser test, the documentation. What it does not: the TLS group of the Cloudflare edge and of the visitor's browser. Plan: (a) in Chromium the Chrome DevTools Protocol reports `securityDetails.keyExchangeGroup` for a response; the production smoke test records it and the e2e test asserts it only against a local TLS endpoint that supports the hybrid group, because CI Chromium and the dev worker are plain HTTP; (b) the self-hosting guide names stacks that negotiate `X25519MLKEM768` (Go 1.24 and later, OpenSSL 3.5 and later, current Caddy and Cloudflare) and says what to check; (c) the privacy and security pages state that board confidentiality does not depend on the transport. WebRTC DTLS is not post-quantum in any browser today; the sealed envelopes on the data channel are what protect the board, and the page says so.

## 9. Proving no degradation (the contract)

Baseline first: task 1.2 measures today's numbers and commits `quality/pq-benchmark.json` (the same pattern as `quality/kdf-benchmark.json`) before any code changes. Each row is a gate in the local gate and in CI; a threshold may be raised only by the owner, in the file comment, as the bundle budget history shows.

| Dimension | Measured by | Threshold (proposed, set from the baseline in task 1.2) |
| --- | --- | --- |
| Entry chunk | `scripts/check-bundle-size.mjs` | unchanged (62.9 kB gzip). The post-quantum module is a lazy chunk |
| Total JS | same script | the lazy chunk is counted in the total; the owner approves any rise of the 503 kB cap in the PR, as for earlier changes. Estimate **[measure]**: ML-KEM and ML-DSA together are a few tens of kB gzip; group 1 imports ML-KEM only (tree-shaken, the library is `sideEffects: false` with per-algorithm entry points) |
| Old board | e2e with a `c=` link: network log | zero requests for the post-quantum chunk |
| KEM cost | `pq-benchmark.mjs` in Node and in Chromium with CPU throttled 4x and 6x (mid-range phone proxy), plus a real-device row in `docs/owner-checks.md` | keygen + encaps + decaps of one hand-off under 250 ms at 6x throttle; one hand-off adds under 300 ms to a join (the existing SAS and approval take seconds) |
| Session start | same | hybrid key derivation under 100 ms at 4x, off the critical path (computed while the socket connects) |
| Presence | size test | announce grows by at most 2.3 KB, sent once; no bundle in cursor-rate frames |
| Event latency (group 2) | e2e timing, throttled | publish-to-render median not above baseline + 30 ms; sign + verify per event under 15 ms at 4x **[measure]**, else the event profile drops to ML-DSA-44 hybrid, recorded here |
| Cold open of a long board (group 2) | e2e with a 3,000-event fixture | within 10 % of baseline when a snapshot exists; without one, verification in a worker pool keeps frames under 50 ms and total under baseline x 2 |
| Relay buffer (group 2) | `docs/capacity.md` arithmetic | the number of events kept in the 4 MiB buffer is reported and the free-plan limits are re-checked before the group ships |
| Existing features | `pnpm e2e:core` and the full e2e | all green, no test removed or skipped; new e2e for join, move, ballot, card on a `q` link |
| Graceful migration | e2e with a fixture of an old board, an old `.retro`, an old `.rbv` | opens unchanged |
| Fallback never weaker | unit tests of every failure path; static check that no module outside the registry names an algorithm | zero silent fallbacks |
| CSP and Lighthouse | e2e guard and `pnpm lighthouse` | CSP identical; landing and board budgets met |

## 10. The product tells users (accurately)

Claims are made at three levels, each tied to the register `docs/security/post-quantum.md`:

- **"Post-quantum encrypted"** (the shield, the badge) means: the board's confidentiality rests only on 256-bit symmetric keys and on hybrid key establishment. It does not claim post-quantum signatures until group 2 ships, and the explanation says that in one sentence.
- **Home page.** A hero badge and a feature section (copy below), in fr and en, with the link to the security page. The captain has authorised the home page copy and the feature section for the next release, so it does not wait for the landing storyboard. **Layout dependency:** the section uses the existing feature-card pattern and design tokens; if the captain's landing storyboard changes the page structure before group 1 merges, the section moves to where the storyboard puts it and only its position changes, not its copy, keys or tests. The badge in the hero is a small element that the storyboard may restyle.
- **Security page, guide, README, release notes, shield explanation.** One short text each, same facts, same limits.

Draft English copy (French in the task): *"Post-quantum encrypted. A quantum computer built years from now should not be able to open a retro recorded today. New boards use 256-bit keys and a hybrid key exchange (X25519 with ML-KEM, the pairing browsers already use on the web). Signatures are still classical; we say what is covered and what is not on the security page."* The guard test fails any build that contains the words without the suite.

## 11. Tests, review and supply chain

- Known-answer vectors: ML-KEM-1024 from the library's published NIST vectors (ACVP), X25519 and Ed25519 from the RFCs already in `curves.ts`, the combiner from vectors generated by a second implementation (Python `kyber-py` or Go `crypto/mlkem`, committed as data with the script that made them). A boot-time self-test runs the KEM known answer before the first use, as `curves.ts` does for curves.
- Property and failure tests: round trip, every field flipped, truncated, extended, wrong purpose, wrong recipient, swapped bundle and id, all-zero X25519 output, implicit-rejection path.
- Mutation testing (Stryker) on the new modules, baseline added to `quality/mutation-baseline.json`.
- Review: the combiner and the signature composition are the two constructions of ours. Gate for group 1: written self-review against the cited constructions plus the cross-implementation vectors. An independent cryptographic review is requested and tracked in `docs/owner-checks.md`; it is **blocking for group 3 (pairing)** and for any claim stronger than the register's. The security page says whether it has happened.
- Library: audit status of `@noble/post-quantum` **must be re-verified when the version is pinned** (the project describes itself as auditable and ships PGP-signed, provenance-built releases; this change does not assume an independent audit exists). The ADR records what is found, and the residual risk is stated on the security page if there is none. Mitigations: hybrid construction, known-answer tests, a second-implementation check, a pinned version and a lockfile reviewed at every upgrade. Licence MIT (compatible), size and dependencies (`@noble/curves`, `@noble/hashes`, `@noble/ciphers`) checked by `check-licenses`, OSV and knip; a `sideEffects` and tree-shaking check keeps ML-DSA out of group 1's chunk.

## 12. Open questions

1. **Bundle in presence versus on request.** Group 1 sends the 2.2 KB bundle once in the join announcement. If the measured presence cost is above threshold, the bundle moves to a peer `key` frame requested by id; same checks. Decided at task 1.5 from the benchmark.
2. **ML-KEM-768 or 1024 on phones.** 1024 is the default; the benchmark decides whether `pq1-768` is needed.
3. **Per-event signature size.** Hybrid ML-DSA-65 adds about 4.5 KB of base64url per event; `LIMITS.maxMessageBytes` (16 KiB) and the relay buffer (2,000 envelopes, 4 MiB) must move together. Task 2.1 measures and may choose a batch-signature or ML-DSA-44 alternative for the event profile only.
4. **Recovery key length.** 256 bits is 52 typed characters; if usability testing shows it is a loss, the QR route stays and a typed fallback with a checksum is kept; the 160-bit key remains accepted.
5. **Passcode derivation on `q` boards.** Argon2id in a worker versus PBKDF2: measured in task 1.2.
6. **Independent audit** of the library and of our combiner: owner decision on whether to commission one.
