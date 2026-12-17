import { createHash, createPublicKey, verify as osslVerify } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import {
  hybridSigningKeys,
  isHybridId,
  mlDsaSelfTest,
  proofBytes,
  PROOF_BYTES,
  proveHybrid,
  SIG_CONTEXT,
  signClassicHalf,
  signHybrid,
  toBase64Url,
  useMlDsa,
  utf8,
  verify,
  verifyHybrid,
} from '../src'

/** Hybrid signatures of facilitator authority (change post-quantum-encryption, group 2). */
const seed = Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 1) & 255)
const message = utf8('rb/event/v1\nroom\n{}')
afterEach(() => useMlDsa(null))

const realBackend = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa87
const flipAt = (bytes: Uint8Array, at: number) => Uint8Array.from(bytes, (v, i) => (i === at ? v ^ 1 : v))

describe('hybrid signing keys', () => {
  it('are the same for the same seed, keep the Ed25519 key of that seed, and have a 44-character identity', async () => {
    const a = await hybridSigningKeys(seed)
    const b = await hybridSigningKeys(seed)
    const c = await hybridSigningKeys(flipAt(seed, 0))
    expect(a.id).toBe(b.id)
    expect(a.id).not.toBe(c.id)
    expect(a.id).toHaveLength(44)
    expect(isHybridId(a.id)).toBe(true)
    expect(a.edPrivate).toEqual(seed)
    expect(a.dsaPublic).toHaveLength(2592)
  })
  it('an identity is the version byte and the truncated SHA-384 of both public keys', async () => {
    const k = await hybridSigningKeys(seed)
    const hash = createHash('sha384').update(k.edPublic).update(k.dsaPublic).digest().subarray(0, 32)
    expect(k.id).toBe(toBase64Url(new Uint8Array([2, ...hash])))
  })
  it('isHybridId refuses a classical key and anything around the shape', () => {
    expect(isHybridId('A'.repeat(43))).toBe(false)
    expect(isHybridId(`Ag${'x'.repeat(42)}`)).toBe(true)
    expect(isHybridId(`Av${'x'.repeat(42)}`)).toBe(true)
    for (const bad of [
      `Af${'x'.repeat(42)}`,
      `Aw${'x'.repeat(42)}`,
      `Bg${'x'.repeat(42)}`,
      `Ag${'x'.repeat(41)}`,
      `Ag${'x'.repeat(43)}`,
      `!Ag${'x'.repeat(42)}`,
      `Ag${'x'.repeat(42)}!`,
    ])
      expect(isHybridId(bad), bad.slice(0, 4)).toBe(false)
  })
})

describe('hybrid signatures', () => {
  it('verify with both halves, with the sizes the schemas are built from', async () => {
    const k = await hybridSigningKeys(seed)
    const { signature, proof } = await signHybrid(k, message)
    expect(signature).toHaveLength(64)
    expect(proof).toHaveLength(PROOF_BYTES)
    expect(toBase64Url(proof)).toHaveLength(9668)
    expect(await verifyHybrid(k.id, signature, proof, message)).toBe(true)
    expect(await verifyHybrid(k.id, await signClassicHalf(k, message), await proveHybrid(k, message), message)).toBe(
      true,
    )
    expect(proofBytes(toBase64Url(proof))).toEqual(proof)
    expect(proofBytes('not*base64')).toBeNull()
  })
  it('need BOTH: a bad Ed25519 half, a bad ML-DSA half, another message or another identity are refused', async () => {
    const k = await hybridSigningKeys(seed)
    const other = await hybridSigningKeys(flipAt(seed, 1))
    const { signature, proof } = await signHybrid(k, message)
    expect(await verifyHybrid(k.id, flipAt(signature, 0), proof, message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, flipAt(proof, PROOF_BYTES - 1), message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, flipAt(proof, 40), message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, flipAt(proof, 0), message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, proof, utf8('another'))).toBe(false)
    expect(await verifyHybrid(other.id, signature, proof, message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, proof.subarray(0, PROOF_BYTES - 1), message)).toBe(false)
    expect(await verifyHybrid(k.id, signature, new Uint8Array([...proof, 0]), message)).toBe(false)
    // A valid proof of other keys does not carry this identity.
    expect(
      await verifyHybrid(
        k.id,
        (await signHybrid(other, message)).signature,
        (await signHybrid(other, message)).proof,
        message,
      ),
    ).toBe(false)
  })
  it('both halves are domain separated: the Ed25519 half does not verify over the bare message', async () => {
    const k = await hybridSigningKeys(seed)
    const { signature } = await signHybrid(k, message)
    expect(await verify(k.edPublic, signature, message)).toBe(false)
    expect(await verify(k.edPublic, signature, utf8(`${SIG_CONTEXT}\nrb/event/v1\nroom\n{}`))).toBe(true)
  })
  it('are what an independent implementation (OpenSSL) accepts', async () => {
    const k = await hybridSigningKeys(seed)
    const { proof } = await signHybrid(k, message)
    const spki = createPublicKey({
      key: Buffer.from(k.dsaPublic),
      format: 'raw-public',
      asymmetricKeyType: 'ml-dsa-87',
    } as never)
    const signed = Buffer.concat([Buffer.from(`${SIG_CONTEXT}\n`), Buffer.from(message)])
    expect(
      osslVerify(
        null,
        signed,
        { key: spki, context: Buffer.from(SIG_CONTEXT) } as never,
        Buffer.from(proof.subarray(32 + 2592)),
      ),
    ).toBe(true)
  })
  it('a malformed input is false, never an exception', async () => {
    const k = await hybridSigningKeys(seed)
    const { proof } = await signHybrid(k, message)
    expect(await verifyHybrid(k.id, new Uint8Array(3), proof, message)).toBe(false)
    useMlDsa({
      ...(await realBackend()),
      verify: () => {
        throw new Error('broken')
      },
    })
    expect(await verifyHybrid(k.id, await signClassicHalf(k, message), proof, message)).toBe(false)
  })
})

describe('the known-answer self-test of ML-DSA guards every use', () => {
  type Backend = Awaited<ReturnType<typeof realBackend>>
  const wrong = async (change: (real: Backend) => Partial<Backend>) => {
    const real = await realBackend()
    useMlDsa({ ...real, ...change(real) })
    return mlDsaSelfTest()
  }
  it('passes with the library and fails for a wrong key, a wrong verifier or a backend that throws', async () => {
    expect(await mlDsaSelfTest()).toBe(true)
    expect(
      await wrong((r) => ({
        keygen: (s) => {
          const k = r.keygen(s)
          return { ...k, publicKey: flipAt(k.publicKey, 0) }
        },
        verify: () => true,
      })),
    ).toBe(false)
    expect(await wrong(() => ({ verify: () => false }))).toBe(false)
    expect(await wrong(() => ({ verify: () => true }))).toBe(false)
    expect(
      await wrong(() => ({
        keygen: () => {
          throw new Error('broken')
        },
      })),
    ).toBe(false)
  })
  it('a backend that fails signs and derives nothing', async () => {
    const k = await hybridSigningKeys(seed)
    useMlDsa({ ...(await realBackend()), verify: () => false })
    await expect(hybridSigningKeys(seed)).rejects.toThrow('post-quantum self-test failed')
    await expect(proveHybrid(k, message)).rejects.toThrow('post-quantum self-test failed')
  })
})

describe('the domain strings and the self-test, exactly', () => {
  it('the Ed25519 half signs the message under the "rb/sig/pq1" prefix and the ML-DSA seed is the HKDF of that label', async () => {
    const keys = await hybridSigningKeys(seed)
    const half = await signClassicHalf(keys, message)
    expect(await verify(keys.edPublic, half, utf8(`rb/sig/pq1\n${new TextDecoder().decode(message)}`))).toBe(true)
    expect(SIG_CONTEXT).toBe('rb/sig/pq1')
    const real = await realBackend()
    let seen: Uint8Array | null = null
    useMlDsa({
      ...real,
      keygen: (s?: Uint8Array) => {
        if (s) seen = s
        return real.keygen(s)
      },
    } as typeof real)
    await hybridSigningKeys(seed)
    const { hkdf384 } = await import('../src')
    expect(seen).toEqual(await hkdf384(seed, new Uint8Array(), utf8('rb/sig/pq1/mldsa87'), 32))
  })
  it('the self-test fails when the backend gives another key than the known answer, or accepts a signature of another message', async () => {
    const real = await realBackend()
    useMlDsa({ ...real, keygen: (s?: Uint8Array) => real.keygen(flipAt(s ?? new Uint8Array(32), 0)) } as typeof real)
    expect(await mlDsaSelfTest()).toBe(false)
    useMlDsa({ ...real, verify: () => true } as typeof real)
    expect(await mlDsaSelfTest()).toBe(false)
    useMlDsa(real)
    expect(await mlDsaSelfTest()).toBe(true)
  })
})

describe('the self-test checks a tampered message under the same context', () => {
  it('verifies the signature of the message, then a message that differs in its last character, both with the context of the suite', async () => {
    const real = await realBackend()
    const calls: Array<{ message: string; context: string }> = []
    useMlDsa({
      ...real,
      verify: (sig: Uint8Array, m: Uint8Array, pk: Uint8Array, o?: { context?: Uint8Array }) => {
        calls.push({
          message: new TextDecoder().decode(m),
          context: new TextDecoder().decode(o?.context ?? new Uint8Array()),
        })
        return real.verify(sig, m, pk, o)
      },
    } as typeof real)
    expect(await mlDsaSelfTest()).toBe(true)
    expect(calls).toEqual([
      { message: 'rb/self-test', context: SIG_CONTEXT },
      { message: 'rb/self-tesT', context: SIG_CONTEXT },
    ])
  })
})
