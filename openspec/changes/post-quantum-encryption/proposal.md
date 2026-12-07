# Proposal

## Why

Captain's intent (2026-12-07): use post-quantum encryption everywhere in RetroBoard, say so on the home page as a key feature, and ship the first true slice in the next release.

The threat is "harvest now, decrypt later": the relay, Cloudflare, a Wi-Fi owner or a cloud drive that stores a `.rbv` file can record ciphertext today and open it when a quantum computer exists. What the code does today (read from `packages/crypto`, `packages/protocol`, `apps/web/app/transport`, `packages/sync`):

| Asset | Today | Quantum exposure |
| --- | --- | --- |
| Board events (envelope `ct`) | AES-256-GCM under `HKDF-SHA-256(roomKey, roomId)`; the room key is **128 bits** for boards made since ADR-0029 and travels in the URL fragment | Symmetric. The cipher is 256-bit but the key behind it is 128-bit (Grover: about 2^64 steps). Not broken, but below the 256-bit margin |
| Board link hand-off (join by code, move to a fresh link) | The link, which holds the room key, is sealed with X25519 + HKDF + AES-GCM (`sealTo`) and travels through the relay | **Broken by a quantum computer.** A recorded hand-off yields the link, so the whole recorded board opens, whatever the key length. This is the one place where a harvested byte string unlocks a board |
| Sealed ballot, sealed poker card | Same `sealTo` to an X25519 key derived from the facilitator secret or the round | Broken: individual votes (tied to a voter id) are readable by anyone who holds the link and a quantum computer |
| Event signatures, snapshots, facilitator authority, `room.moved`, `participant.*` bodies | Ed25519 (WebCrypto, `@noble/curves` fallback) | Forgeable by a quantum computer **in real time or on a board that is still being accepted**; no confidentiality impact |
| Sealed vault objects and `.rbv` file | AES-256-GCM, 256-bit master key wrapped by Argon2id (password) and by a 160-bit recovery key | Symmetric: sound, but the 160-bit recovery wrap is below the margin, and a file in a cloud drive is the textbook "store now" target |
| Device pairing (sync-ux group 5, not built) | Planned classical PAKE | Would be recordable and breakable offline |
| Board file, encrypted report, local replica, passcode vault | AES-256-GCM under keys derived from the link, a passphrase (PBKDF2) or a non-extractable device key | Symmetric; passphrase entropy is the limit |
| Transport | TLS 1.3 to Cloudflare; WebRTC data channels (DTLS) between peers | Browsers already negotiate hybrid `X25519MLKEM768` with Cloudflare; DTLS is classical, but everything on it is already a sealed envelope |

The fix has a shape: (1) make every key a link carries 256 bits, (2) replace every public-key step by a **hybrid** one (X25519 together with ML-KEM, never ML-KEM alone), (3) later make signatures hybrid (Ed25519 together with ML-DSA), (4) version every format so the suite can change again, and (5) refuse to fall back to a weaker suite where a board or vault declared a stronger one. Nothing else in the architecture moves: no server storage, no new origin, no WebAssembly (the library is pure JavaScript, so the CSP is unchanged).

## What Changes

Delivered in six groups, each shippable as its own pull request (see `tasks.md`). **Group 1 is the smallest slice that makes "post-quantum" true and ships in the next release.**

1. **Post-quantum for new boards (next release).** A new link syntax `#q=` carries 256-bit room and facilitator secrets; the content key schedule moves to HKDF-SHA-384; every hand-off that seals something to a public key (join by code, move to a fresh link, sealed ballot, sealed poker card) uses a versioned hybrid KEM (X25519 + ML-KEM-1024) from `@noble/post-quantum`; participants advertise a hybrid key; a `q` board never accepts an X25519-only hand-off. The product says so: home page feature section and badge, an in-app "Post-quantum encrypted" indicator, a security page, README, guide and release notes, in French and English, with a claims register that keeps the wording true. Old boards and old links keep working unchanged.
2. **Post-quantum signatures.** Hybrid Ed25519 + ML-DSA (65 for events, 87 for root authority), key ids in place of raw keys, a board "crypto floor" that only goes up, verification off the main thread.
3. **Vault, `.rbv`, sync and pairing.** Version 2 objects and `info.json` (suite id, SHA-384 binding), a 256-bit recovery key, and the rule that no vault key may travel under a classical-only key agreement (binds the pairing design).
4. **Export and local data.** Versioned board file, encrypted report with a stronger passphrase derivation, documented at-rest keys.
5. **Migration.** "Upgrade to post-quantum" for existing boards through the existing move to a fresh link, lazy re-sealing of vault objects, floors and a written deprecation path.
6. **Assurance.** TLS key-exchange proof in the smoke test and in the self-hosting guide, supply-chain gates for the new dependency, crypto-agility drill, mutation baseline, security page completed.

A **no-degradation contract** (design, "Proving no degradation") makes speed, bundle size, handshake latency, existing features, migration and fallback behaviour measurable gates, not intentions.

Out of scope: any server-side storage or key escrow; changing the relay protocol in group 1 (the envelope stays version 2); post-quantum TLS configuration of the Cloudflare zone (not in this repository, only proven and documented); replacing AES-256-GCM; claiming post-quantum for third-party storage providers or sign-in (OneDrive and others are reached over the user's browser TLS); NIST-level certification or compliance claims; FN-DSA (Falcon) and SLH-DSA.

Bounded contexts touched: Access (keys, links, signatures, hand-offs), Voting and Estimation (sealed ballot and card), Sync and Vault (`packages/sync`), Export, Presence (key advertisement), Landing and Docs. Adapters: `packages/crypto`, `packages/protocol`, `apps/web` (transport, adapters, pages), `scripts`, `quality`.

Free-plan budget: group 1 adds no relay traffic beyond one larger presence announcement per participant (about 2.2 KB once at join) and hybrid hand-offs of about 2 KB each (one per join or move); sealed ballots grow from about 134 to about 2.2 KB of base64url per vote. Group 2 grows every event by the hybrid signature (about 4.5 KB of base64url) and is gated by the capacity numbers in `docs/capacity.md` before it ships. The relay stays memory-only and never touches Durable Object storage.

## Capabilities

### New Capabilities

- `post-quantum-crypto`: the suite, the hybrid constructions, formats and versions, downgrade protection, crypto agility, tests and supply chain.

### Modified Capabilities

- `room-access`: 256-bit link syntax, hybrid hand-offs, post-quantum floor of a board, the shield state.
- `voting`: the sealed ballot is sealed to a hybrid key on a post-quantum board.
- `scrum-poker`: the sealed card is sealed to a hybrid key on a post-quantum board.
- `platform-security`: proof of the TLS key exchange; the security page and the claims register.
- `landing`: the post-quantum feature section and badge.
- `service-pages`: the security page.
- `user-documentation`: guide chapters and what's new.
- `release-delivery`: release notes name the post-quantum change.

## Impact

- New dependency: `@noble/post-quantum` (MIT, pure JavaScript, same author and review model as the `@noble/curves` and `@noble/hashes` already in the lockfile), pinned to an exact version, loaded lazily so the entry chunk does not grow. Audit status and size are recorded in the ADR; bundle budget changes only with the owner's approval, as for every earlier change.
- New ADR (task 1.1) that supersedes the key-size part of ADR-0029 for new boards and refines ADR-0004; ADR-0035, ADR-0037, ADR-0039 and ADR-0041 gain "post-quantum" notes in their own groups, never rewritten.
- `packages/crypto` gains the suite registry, the hybrid KEM, HKDF-SHA-384 and (group 2) the hybrid signature; `packages/domain` key ring gains the `q` syntax; `packages/protocol` presence gains a key id and bundle; `apps/web` gains the indicator, the feature section and the security page; `quality/` gains `pq-benchmark.json`.
- Existing boards, links, `.retro` files and `.rbv` files keep opening; nothing is rewritten without the person's action (group 5).
