# Design

- L2: one predicate `kdfFitsKind` in `packages/crypto/src/kdf.ts`, applied in `wrapMasterKey` (throws) and `unwrapMasterKey` (null, before any derivation). `deriveWrapKey` itself stays kind-agnostic: the recovery wrap and the sealed file call it directly.
- L4: `checkFrame` keeps the cheap length test, then compares the UTF-8 byte count; the shared `TextEncoder` allocates one buffer per frame under 256 KiB.
- L6: the host comes from the already validated https origin (`isJiraSite`), shown beside the key with the muted text style.
