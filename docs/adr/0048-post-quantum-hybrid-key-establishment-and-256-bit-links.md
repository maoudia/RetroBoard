---
status: accepted
date: 2026-12-07
decision-makers: Moncef Aoudia
---

# Post-quantum hybrid key establishment and 256-bit links for new boards

## Context and Problem Statement

Anyone on the path (a network, the relay, Cloudflare, a storage provider) can record ciphertext today and open it when a quantum computer exists. The only recorded bytes that would unlock a whole board are the hand-offs that seal a board link to an X25519 key (join by code, move to a fresh link); sealed votes and poker cards are sealed the same way. The board key itself is 128 bits since ADR-0029. OpenSpec change `post-quantum-encryption` (group 1) fixes this for new boards and keeps old boards working. Refines ADR-0004, supersedes the key-size part of ADR-0029 for new boards.

## Decision Drivers

* A recording made today must not be openable later, for every board made from now on
* Never post-quantum alone: a young algorithm must not be the only protection
* No server storage, no new origin, strict CSP (no WebAssembly), nothing readable for the relay
* Old links, boards, files keep working; no silent fallback to a weaker suite
* No loss of speed or features on a phone

## Considered Options

* Hybrid X25519 + ML-KEM-1024, 256-bit keys, `q=` links
* Hybrid X25519 + ML-KEM-768 (the TLS pairing)
* ML-KEM alone
* Keep 128-bit keys and classical hand-offs

## Decision Outcome

Chosen option: "Hybrid X25519 + ML-KEM-1024, 256-bit keys, `q=` links", because hand-offs, sealed votes and cards are rare (tens per board), so the extra 500 bytes over ML-KEM-768 buy the highest NIST category where it is cheap, and 256-bit link keys remove the Grover discount that ADR-0029 accepted.

* Suite `pq1` (registry in `packages/crypto/src/suite.ts`): X25519 + ML-KEM-1024, AES-256-GCM, SHA-384 for HKDF, transcripts and key ids.
* Combiner: `key = HKDF-SHA-384(ss_mlkem | ss_x25519, salt = SHA-384(label | ephemeral key | recipient X25519 key | ML-KEM ciphertext | ML-KEM key), info = "rb/seal/pq1|" + purpose)`, then AES-256-GCM with the suite, the purpose and the caller's context as authenticated data. The format is chosen by the key it is sealed to (a 1,602-byte bundle with a version byte), never by sniffing the ciphertext. All private keys derive from one 32-byte seed per identity.
* Links: `#q=<room 22><key 43>[<secret 43>]` with the optional `&p=`, `&m=`, `&d=`. The content key is `HKDF-SHA-384(roomKey, roomId, "rb/content/v2")`, the file key `rb/file/v2`. Older clients refuse a `q` link; old links are parsed and produced as before.
* Floor: a `q` board never hands anything to an X25519-only participant. A participant announces its hybrid key as an id and a bundle in presence; the bundle is checked against the id before anything is sealed to it. The safety number of a join commits to the SHA-384 of the whole bundle; a `q` holder ignores a knock that carries no commitment to a bundle. The envelope stays version 2 and the relay is unchanged.
* New boards and poker rooms are always `q`. Signatures stay Ed25519 until group 2 (hybrid ML-DSA); the product says so.
* Fallback if a phone benchmark fails: ML-KEM-768 + X25519 as a different suite id, chosen at build time, never at run time. `quality/pq-benchmark.json` holds the numbers.
* Library: `@noble/post-quantum` 0.7.1 (MIT, pure JavaScript, same author and build practices as `@noble/curves`, lazy chunk, exact pin). **No independent audit of this version was found when pinning; the security page says so.** The ML-KEM backend must reproduce a known answer produced by OpenSSL before any use, and the whole construction is cross-checked in both directions against a second implementation (Node and OpenSSL, no shared code) in `packages/crypto/test/kem.test.ts`.

### Consequences

* Good, because a recorded hand-off, vote or card of a new board stays closed against a quantum computer, and the claim on the home page is backed by code and tests listed in `docs/security/post-quantum.md`
* Good, because old boards, links, files and the relay are untouched; the CSP is byte-identical
* Bad, because links are longer (65 characters for a participant instead of 48) and the combiner is a construction of ours, reviewed here and by the tests, with an independent review requested (`docs/owner-checks.md`)
* Bad, because a presence announce grows by about 2.2 KB and a sealed vote from about 135 to 2,227 characters
* Bad, because existing boards are not post-quantum until they are moved (group 5), and signatures, vault files and pairing are later groups

## More Information

OpenSpec change `post-quantum-encryption` (design 2, 3, 6). Related: ADR-0004, ADR-0029, ADR-0035, ADR-0039, ADR-0041. ML-KEM is FIPS 203; the hybrid pairing follows the construction of the X-Wing draft and of the TLS `X25519MLKEM768` group, generalised to ML-KEM-1024. Revisit when a browser ships native ML-KEM in WebCrypto (swap the backend behind the same known-answer test) and when group 2 lands.
