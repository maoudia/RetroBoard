# Post-quantum claims register

Every sentence in the product, the site, the guide and the README that says "post-quantum" or "post-quantique" is backed here by the code and the test that make it true (OpenSpec change `post-quantum-encryption`, ADR-0048). `scripts/quality/test/pq-claims.test.ts` fails when a file says it and is not listed under "Where the claim appears", and when the home page or the shield render it without the build flag `POST_QUANTUM_SHIPPED` (`packages/crypto/src/suite.ts`).

## What is claimed, and what is not

**Claimed (group 1):** on a board or poker room made since this release (a `q=` link), confidentiality rests only on 256-bit symmetric keys and on hybrid key establishment (X25519 together with ML-KEM-1024). A recording of the relay traffic, of a join hand-off, of a move hand-off, of a sealed vote or of a sealed poker card made today cannot be opened by a future quantum computer unless it breaks both X25519 and ML-KEM-1024 and AES-256.

**Claimed (group 2):** on a board made since this release, whose genesis declares it (`sig` 2 or 3), the facilitator's authority is signed with Ed25519 together with ML-DSA-87, and at level 3 every participant's events are signed with Ed25519 together with ML-DSA-65 (ADR-0053). The shield says so only from the floor the board's own genesis declared, which a facilitator may raise and nobody may lower.

**Not claimed:** authenticity of poker rooms (they sign with Ed25519 alone) and of boards made before this release, the sync vault and `.rbv` files (group 3), exports (group 4), boards made before this release (they keep 128-bit keys; group 5 offers a move), and the transport (TLS and WebRTC are negotiated by the browser; board content does not depend on them).

## Claims and their proof

| Claim | Code | Test |
| --- | --- | --- |
| New boards and poker rooms have 256-bit secrets in a `q=` link | `apps/web/app/utils/invite.ts` (`newKeyRing`), `packages/domain/src/access/keyring.ts` | `packages/domain/test/keyring.test.ts`, `apps/web/test/invite-link.test.ts` |
| Board content is AES-256-GCM under a key derived with HKDF-SHA-384 from that 256-bit key | `packages/crypto/src/room.ts` (`deriveContentKeyPq`), `apps/web/app/utils/content-key.ts` | `apps/web/test/room-move-flow-pq.test.ts` ("encrypts under the SHA-384 content key and under no other") |
| The board link handed to a joiner is sealed with the hybrid KEM, and a `q` board refuses a classical knock | `apps/web/app/utils/join-flow.ts`, `packages/crypto/src/kem.ts` | `apps/web/test/join-flow-pq.test.ts` |
| The new link of a move is sealed to a hybrid key and signed; a classical hand-off or a downgrading link is refused | `apps/web/app/transport/room-move.ts` | `apps/web/test/room-move-pq.test.ts`, `apps/web/test/room-move-flow-pq.test.ts` |
| Sealed votes and poker cards of a `q` board are sealed to a hybrid key | `packages/crypto/src/ballot.ts`, `packages/crypto/src/poker.ts`, `apps/web/app/poker/client.ts` | `packages/crypto/test/ballot.test.ts`, `packages/crypto/test/poker.test.ts`, `apps/web/test/poker-client.test.ts` |
| The hybrid construction needs both halves, opens nothing when any byte changes, and matches an independent implementation | `packages/crypto/src/kem.ts` | `packages/crypto/test/kem.test.ts` (OpenSSL cross-check in both directions, known answer, every field flipped) |
| No silent downgrade: an unknown suite is refused, a hybrid failure never retries classically, a peer with only an X25519 key receives nothing on a `q` board | `packages/crypto/src/suite.ts`, `apps/web/app/transport/room-move.ts`, `apps/web/app/utils/join-flow.ts` | `kem.test.ts`, `room-move-pq.test.ts`, `join-flow-pq.test.ts` |
| Boards made before this release open as before and never show the post-quantum state | `packages/domain/src/access/keyring.ts`, `apps/web/app/components/EncryptionBadge.vue` | `keyring.test.ts`, `invite-link.test.ts`, `scripts/quality/test/pq-claims.test.ts` |
| The relay sees only ciphertext and the same envelope fields as before | `packages/protocol/src/envelope.ts` (envelope unchanged) | `apps/web/test/poker-client.test.ts` (frames carry five fields) |
| Events of a `&s=3` board are signed with Ed25519 and ML-DSA-65, both required, with an identity of their own profile; verification runs off the main thread | `packages/crypto/src/sig.ts`, `apps/web/app/adapters/signing.ts`, `apps/web/app/adapters/verify-client.ts` | `packages/crypto/test/sig.test.ts` (OpenSSL cross-check, known answer, profiles never verify as each other), `apps/web/test/hybrid-authority.test.ts`, `apps/web/test/verify-client.test.ts` |
| The facilitator's snapshot, genesis and commands are hybrid-signed, and a forged, wrong-key or foreign-room snapshot is refused | `packages/application/src/sync/snapshot.ts` | `apps/web/test/hybrid-snapshot.test.ts` |
| The shield and the security page claim post-quantum signatures only from the floor the genesis declared; `crypto.floor` only raises it | `packages/domain/src/access/ledger.ts`, `apps/web/app/components/EncryptionBadge.vue` | `packages/domain/test/floor.test.ts`, `scripts/quality/test/pq-claims.test.ts` |
| The board file (`.retro`) of a `q` board carries `ver: 2` and its suite and is sealed under the 256-bit key schedule (`rb/file/v2`); an old file opens only on an old board and the reverse is refused | `apps/web/app/transport/encrypted.ts` (`exportBoardFile`, `importBoardFile`), `packages/protocol/src/envelope.ts` | `packages/protocol/test/envelope.test.ts`, `packages/crypto/test/pq-exact.test.ts` |
| The encrypted report (version 2) states its `ver`, hash and iteration count in its payload, uses PBKDF2-HMAC-SHA-512, and the app can generate a 120-bit passphrase for it | `packages/exporters/src/report-encrypted.ts`, `apps/web/app/utils/passphrase.ts` | `packages/exporters/test/report-encrypted.test.ts`, `apps/web/test/passphrase.test.ts` |

## Keys kept on the device

The device key, the passcode vault and the local replica are sealed with AES-256-GCM under a non-extractable WebCrypto key (a passcode adds Argon2id). They protect data at rest against someone who copies the browser profile; they are symmetric 256-bit and make no quantum claim beyond that. Nothing in them is a public-key operation, so there is nothing to make hybrid.

## The library

`@noble/post-quantum` 0.8.0, MIT, pure JavaScript, pinned. **No independent audit of this version was found when it was pinned.** The risk is limited by the hybrid construction, by a boot-time known-answer test of the ML-KEM backend produced with OpenSSL (`mlKemSelfTest`), by the two-way cross-check above, and by the exact pin. An independent review of the combiner and the library is requested (`docs/owner-checks.md`).

## Upgrading the library (checklist)

`@noble/post-quantum` is pinned to an exact version and never upgraded by a grouped dependency update. For a bump, in one pull request:

1. Read the release notes and the GitHub advisories of the package; run `pnpm audit` and the OSV scan.
2. Compare the published tarball with the repository tag: `npm pack @noble/post-quantum@<new>` and diff `package/` against `git archive <tag>` of `paulmillr/noble-post-quantum` (built files excepted); any file that is not in the tag is a stop.
3. Check the licence is still MIT and the entry chunk has not grown (`pnpm size`).
4. Run `packages/crypto` tests (known answers, the OpenSSL cross-check, `mlKemSelfTest`, `mlDsaSelfTest`) and `quality/pq-benchmark.mjs`; record the numbers in the pull request.
5. Update the version in this file and in ADR-0048's "Library" paragraph.

An automated job for step 2 needs a workflow file and is tracked in `docs/owner-checks.md`.

## Where the claim appears

The words appear only in these files (the guard test reads this list):

- `apps/web/app/components/EncryptionBadge.vue`
- `apps/web/app/components/SecurityPage.vue`
- `apps/web/app/components/UpgradeDialog.vue`
- `apps/web/app/pages/index.vue`
- `packages/i18n/src/en/landing.ts`
- `packages/i18n/src/en/setup.ts`
- `packages/i18n/src/fr/landing.ts`
- `packages/i18n/src/fr/setup.ts`
- `packages/i18n/src/security.ts`
- `README.md`
- `docs/user-guide/en/invite.md`
- `docs/user-guide/fr/invite.md`
- `docs/user-guide/en/index.md`
- `docs/user-guide/fr/index.md`
- `docs/user-guide/en/sync.md`
- `docs/user-guide/fr/sync.md`
