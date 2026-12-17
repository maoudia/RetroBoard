---
status: accepted
date: 2026-12-11
decision-makers: Moncef Aoudia
---

# Pair two devices with CPace over the existing room protocol

## Context and Problem Statement

Change `sync-ux`, group 5: two devices that are both open exchange the vault key and a description of the target through a short secret, with no account and no shared folder. The relay is untrusted and keeps nothing. Does the room protocol carry such an exchange unchanged, which password-authenticated key exchange (PAKE) is used, and with which implementation, expiry and attempt limit?

## Decision Drivers

* The relay and anyone watching must not be able to learn the key or to search the secret offline.
* No server-side storage, no new origin, and a change to the protocol only if the existing frames cannot do it.
* A secret short enough to type, in French and in English.
* Audited primitives only.

## Considered Options

* CPace over the existing `eph` frames of a side room
* CPace over a new rendezvous frame type
* SPAKE2 over the existing frames
* A QR code that carries a long random key, with no PAKE

## Decision Outcome

Chosen option: "CPace over the existing `eph` frames of a side room", suite ristretto255 with SHA-512, because a side room with sealed envelopes already carries the join by short code, and CPace is the balanced PAKE the CFRG selected: one message each way, no precomputation, no fixed points to trust. A QR-only key would leave a laptop without a camera with nothing it can type.

* **Rendezvous.** No new frame type, no relay change. The two devices meet in the room `SHA-256("rb-pair-room|" + channel)`, where the channel is the four digits at the start of the code. The channel is public to the relay on purpose: it carries no secret. Envelopes of the handshake are sealed with a key derived from the channel, only so that they have the shape of every other envelope. A handshake is three frames, far under the live budget (60 per 10 s) and `maxConnections`. Live frames are neither buffered nor stored.
* **Exchange.** `hello {sid, share}`, `share {share, tag}`, `confirm {tag}`, then AES-256-GCM with one key per direction and a sequence number in the associated data. The device that typed the code is the CPace initiator. Both sides confirm the key before anything else is sent.
* **Code.** Four channel digits and three words out of 256 (`4821 orange piano taxi`), spelled the same in both languages, also shown as a QR code whose fragment never leaves the browser. 24 bits of secret, usable once.
* **Limits.** The issuer answers one `hello` per code and refuses it after two minutes; any failure burns the code. An attacker gets one guess in 16,777,216 per code shown.
* **Implementation.** CPace as written in draft-irtf-cfrg-cpace over `ristretto255` of `@noble/curves` (audited, MIT, already a dependency) and WebCrypto SHA-512, checked against the published test vectors of the draft (`packages/crypto/test/cpace.test.ts`). It is about 100 lines, lazy-loaded with the pairing screen.

### Consequences

* Good, because the relay, its protocol spec and the free-plan limits stay as they are.
* Good, because a recording relay holds shares and sealed boxes that give it nothing to search.
* Bad, because the protocol layer around the audited group operations is ours: an independent review before it is advertised remains an owner step (`docs/owner-checks.md`).
* Bad, because someone who learns or guesses the channel can burn a code by speaking first; the person shows a new one.
* The four digits can collide between two pairings at the same moment: both fail and each shows a new code.

## More Information

* [draft-irtf-cfrg-cpace](https://datatracker.ietf.org/doc/draft-irtf-cfrg-cpace/), appendix B.3 for the vectors.
* ADR-0039 (vault format), ADR-0036 (relay core). Replaces the pairing design of `user-drive-storage` group 10.
* Revisit if a platform PAKE appears in WebCrypto, or if the review asks for a longer secret.

## Post-quantum requirement (2026-12-17, appended, not a rewrite)

OpenSpec change `post-quantum-encryption`, task 3.3. The vault key travels to the paired device only under a hybrid key agreement (X25519 + ML-KEM-1024, ADR-0048) that the pairing secret authenticates; the CPace transcript alone must not be enough to recover it, so that a recording of a pairing cannot be opened later by a quantum computer. This requirement is not built yet: pairing still derives its channel key from CPace over a classical group. It is blocked on the independent review of the hybrid combiner (`docs/owner-checks.md`), after which a recording-relay test must show that a classical-only attacker holding the transcript does not get the vault key.
