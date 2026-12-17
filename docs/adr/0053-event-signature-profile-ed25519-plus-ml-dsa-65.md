---
status: accepted
date: 2026-12-17
decision-makers: Moncef Aoudia
---

# Event signature profile: Ed25519 plus ML-DSA-65

## Context and Problem Statement

Every board event carries an Ed25519 signature of 86 characters. Group 2 of OpenSpec change `post-quantum-encryption` makes authorship hybrid: Ed25519 and ML-DSA over the same domain-separated message, both required. Which ML-DSA parameter set signs ordinary events, given that an event is sent, relayed, stored in a 2,000-envelope or 4 MB relay buffer and verified by every participant (task 2.1)? The facilitator authority (genesis, snapshots, role events, `room.moved`) is signed seldom and stays ML-DSA-87 (ADR-0048, `packages/crypto/src/sig.ts`).

## Decision Drivers

* Per-event size against `LIMITS.maxMessageBytes`, `RELAY_BUFFER_BYTES` and `docs/capacity.md`
* Verification time on a phone (4x and 6x CPU throttle, `quality/pq-benchmark.json`), because a cold open verifies every event of the log
* Never post-quantum alone: Ed25519 stays in the pair
* No degradation: the thresholds of the contract in `quality/pq-benchmark.mjs`

## Considered Options

* Hybrid Ed25519 + ML-DSA-44 (NIST category 2)
* Hybrid Ed25519 + ML-DSA-65 (NIST category 3)
* Hybrid Ed25519 + ML-DSA-87 for events too (category 5)

## Decision Outcome

Chosen option: "Hybrid Ed25519 + ML-DSA-65", because it is the parameter set NIST recommends for general use (category 3, the level of AES-192), it already signs events in `sig.ts`, and its cost over ML-DSA-44 is small where it matters: verification at 6x throttle is 7.6 ms against 5.5 ms (`quality/pq-benchmark.json`, dated 2026-12-07), signing 42 ms against 16 ms, once per event typed by a person. ML-DSA-87 would add 70 percent to the size for a category that authorship of a sticky note does not need; it stays reserved for the root authority, which is signed rarely and lives for the whole board.

Size, per event (FIPS 204 sizes, base64url, plus the 64-byte Ed25519 half):

| Profile | Signature bytes | In an envelope (base64url) | Public key bundle |
| --- | --- | --- | --- |
| Ed25519 today | 64 | 86 characters | 32 bytes |
| Ed25519 + ML-DSA-44 | 64 + 2,420 | 3,312 characters | 32 + 1,312 |
| Ed25519 + ML-DSA-65 | 64 + 3,309 | 4,498 characters | 32 + 1,952 |
| Ed25519 + ML-DSA-87 | 64 + 4,627 | 6,255 characters | 32 + 2,592 |

Consequences for the limits (applied in task 2.3, with protocol version 3, never by lowering a protection):

* `LIMITS.maxMessageBytes` bounds the plaintext of a message, so it does not change; `MAX_CT_CHARS` in `packages/protocol/src/envelope.ts` is derived from it. The signature is a field of the event inside the ciphertext, so the envelope grows by about 4.4 KB and stays far under `MAX_FRAME_BYTES`.
* The relay buffer holds 2,000 envelopes or 4 MB. At about 5 KB an envelope 4 MB keeps roughly 800 events, so `RELAY_BUFFER_BYTES` is raised to 12 MB (2,000 events at 6 KB), well under the 128 MB of a Durable Object, and `docs/capacity.md` states both numbers. The relay stays memory only.
* A peer announces its bundle once, by its key id (self-certifying: the id is the SHA-384 of the bundle, ADR-0048), not in every event, so the 1,952-byte bundle is paid once per participant and per session.
* A cold open of 3,000 events verifies Ed25519 first and ML-DSA second, in a worker (task 2.5): 3,000 x 7.6 ms is 23 s of CPU at 6x, which is why verification leaves the main thread and caches verified ids; that task owns the 50 ms frame budget.

### Consequences

* Good, because authorship, like confidentiality, no longer rests on one classical assumption, and the choice is made from measured numbers
* Good, because the root authority keeps the strongest set and ordinary events keep the cheaper one
* Bad, because an event grows from about 0.4 KB to about 5 KB, so a late joiner downloads and verifies about ten times more, which task 2.5 and the relay budget absorb
* Bad, because ML-DSA signing is slower than Ed25519 (42 ms at 6x), invisible for typed content and noticeable only for a burst, which is queued

## More Information

OpenSpec change `post-quantum-encryption` (design 2 and 5). Related: ADR-0048, ADR-0037. FIPS 204 for the sizes. Revisit when the phone entry of the benchmark exists (`quality/pq-benchmark.json` asks for a real phone) or when browsers ship native ML-DSA: a smaller set is a new profile id in the registry, never a change of an existing one.
