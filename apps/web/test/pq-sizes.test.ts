import {
  bundleChars,
  ensureHybridBackend,
  hybridKeyPair,
  randomKey,
  sealedChars,
  sealHybrid,
  toBase64Url,
  utf8,
  BUNDLE_BYTES,
  SUITES,
} from '@retroboard/crypto'
import { BUNDLE_RE, isSealed, isSealKey, KEY_RE, LIMITS, SEALED_PQ_RE, SEALED_RE } from '@retroboard/domain'
import { parseLive } from '@retroboard/protocol'
import { describe, expect, it } from 'vitest'

/** The domain cannot import the crypto package, so the sizes it checks are written down there; this test keeps them equal to what is produced. */
describe('sizes the domain and the protocol check against what the crypto produces', () => {
  it('a bundle is exactly what BUNDLE_RE accepts, a key id is a Key, and a 40-byte sealed record is what SEALED_PQ_RE accepts', async () => {
    await ensureHybridBackend()
    const pair = await hybridKeyPair(randomKey())
    expect(BUNDLE_RE.test(toBase64Url(pair.bundle))).toBe(true)
    expect(toBase64Url(pair.bundle)).toHaveLength(bundleChars())
    expect(BUNDLE_BYTES).toBe(SUITES[1].sizes.bundle)
    expect(KEY_RE.test(pair.keyId)).toBe(true)
    const sealed = toBase64Url(await sealHybrid(pair.bundle, utf8('c5'.padEnd(40, ' ')), utf8('a'), 'rb/poker/card'))
    expect(sealed).toHaveLength(sealedChars(40))
    expect(SEALED_PQ_RE.test(sealed)).toBe(true)
    expect(isSealed(sealed)).toBe(true)
    expect(isSealKey(toBase64Url(pair.bundle))).toBe(true)
  })
  it('the old shapes are still accepted and nothing in between is', () => {
    expect(isSealKey('k'.repeat(43))).toBe(true)
    expect(isSealKey('k'.repeat(44))).toBe(false)
    expect(isSealKey('k'.repeat(2135))).toBe(false)
    expect(isSealed('s'.repeat(135))).toBe(true)
    expect(SEALED_RE.test('s'.repeat(2227))).toBe(false)
    expect(isSealed('s'.repeat(2226))).toBe(false)
    expect(isSealed('s'.repeat(2228))).toBe(false)
  })
  it('a presence that announces the hybrid key grows by at most 2.3 KB and is valid; a bundle of another size is not', async () => {
    const pair = await hybridKeyPair(randomKey())
    const base = { t: 'presence' as const, conn: 'c0000000001', name: null, showName: false }
    const classic = { ...base, xkey: 'x'.repeat(43) }
    const hybrid = { ...base, kid: pair.keyId, bundle: toBase64Url(pair.bundle) }
    expect(parseLive(hybrid) !== null).toBe(true)
    expect(parseLive({ ...hybrid, bundle: toBase64Url(pair.bundle).slice(1) }) !== null).toBe(false)
    expect(parseLive({ ...hybrid, kid: 'short' }) !== null).toBe(false)
    expect(JSON.stringify(hybrid).length - JSON.stringify(classic).length).toBeLessThan(2300)
    expect(JSON.stringify(hybrid).length).toBeLessThan(LIMITS.maxMessageBytes)
  })
  it('a sealed vote and a round start with a bundle fit under the message limit', () => {
    expect(2227 + 2136 + 400).toBeLessThan(LIMITS.maxMessageBytes)
  })
})
