import { createHash, createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { fromHex, toHex, utf8 } from '../src/bytes'
import {
  cpaceCheckTag,
  cpaceGenerator,
  cpaceKey,
  cpaceMultiply,
  cpaceScalar,
  cpaceShare,
  cpaceTag,
  lvCat,
} from '../src/cpace'

// draft-irtf-cfrg-cpace-14, appendix B.3 (CPACE-RISTR255-SHA512).
const inputs = {
  prs: utf8('Password'),
  ci: fromHex('6f630b425f726573706f6e6465720b415f696e69746961746f72'),
  sid: fromHex('7e4b4791d6a8ef019b936c79fb7f2c57'),
}
const ya = fromHex('da3d23700a9e5699258aef94dc060dfda5ebb61f02a5ea77fad53f4ff0976d08')
const yb = fromHex('d2316b454718c35362d83d69df6320f38578ed5984651435e2949762d900b80d')
const Ya = 'd40fb265a7abeaee7939d91a585fe59f7053f982c296ec413c624c669308f87a'
const Yb = '08bcf6e9777a9c313a3db6daa510f2d398403319c2341bd506a92e672eb7e307'
const K = 'e22b1ef7788f661478f3cddd4c600774fc0f41e6b711569190ff88fa0e607e09'
const transcript = { sid: inputs.sid, ya: fromHex(Ya), ada: utf8('ADa'), yb: fromHex(Yb), adb: utf8('ADb') }
const ISK =
  '4c5469a16b2364c4b944ebc1a79e51d1674ad47db26e8718154f59faebfaa52d8346f30aa58377117eb20d527f2cbc5c76381f7fd372e89df8239f87f2e02ed1'

describe('CPace ristretto255 with SHA-512', () => {
  it('computes the generator, the shares, the secret point and the session key of the draft', async () => {
    expect(toHex(await cpaceGenerator(inputs))).toBe('a6fc82c3b8968fbb2e06fee81ca858586dea50d248f0c7ca6a18b0902a30b36b')
    expect(toHex((await cpaceShare(inputs, ya)).share)).toBe(Ya)
    expect(toHex((await cpaceShare(inputs, yb)).share)).toBe(Yb)
    expect(toHex(cpaceMultiply(ya, fromHex(Yb))!)).toBe(K)
    expect(toHex(cpaceMultiply(yb, fromHex(Ya))!)).toBe(K)
    expect(toHex((await cpaceKey(ya, fromHex(Yb), transcript))!)).toBe(ISK)
    expect(toHex((await cpaceKey(yb, fromHex(Ya), transcript))!)).toBe(ISK)
  })

  it('prefixes each part with its LEB128 length', () => {
    expect(toHex(lvCat(utf8('1234'), new Uint8Array(0)))).toBe('043132333400')
    expect(toHex(lvCat(new Uint8Array(128)).subarray(0, 2))).toBe('8001')
  })

  it('gives two sides with the same secret the same key and a different secret another one', async () => {
    const run = async (a: string, b: string) => {
      const x = await cpaceShare({ ...inputs, prs: utf8(a) })
      const y = await cpaceShare({ ...inputs, prs: utf8(b) })
      const t = { ...transcript, ya: x.share, yb: y.share }
      return [toHex((await cpaceKey(x.scalar, y.share, t))!), toHex((await cpaceKey(y.scalar, x.share, t))!)]
    }
    const same = await run('orange piano', 'orange piano')
    expect(same[0]).toBe(same[1])
    const other = await run('orange piano', 'orange table')
    expect(other[0]).not.toBe(other[1])
  })

  it('refuses a share that does not decode and the identity', async () => {
    const identity = new Uint8Array(32)
    const garbage = new Uint8Array(32).fill(0xff)
    for (const bad of [identity, garbage, new Uint8Array(3)]) {
      expect(cpaceMultiply(ya, bad)).toBeNull()
      expect(await cpaceKey(ya, bad, transcript)).toBeNull()
    }
  })

  it('draws scalars below 2^252 that differ', () => {
    const a = cpaceScalar()
    expect(a).toHaveLength(32)
    expect(a[31]!).toBeLessThan(16)
    expect(toHex(a)).not.toBe(toHex(cpaceScalar()))
  })

  it('confirms a tag only for the same key, share and associated data', async () => {
    const isk = fromHex(ISK)
    const tag = await cpaceTag(isk, inputs.sid, fromHex(Ya), utf8('ADa'))
    expect(await cpaceCheckTag(tag, isk, inputs.sid, fromHex(Ya), utf8('ADa'))).toBe(true)
    expect(await cpaceCheckTag(tag, isk, inputs.sid, fromHex(Yb), utf8('ADa'))).toBe(false)
    expect(await cpaceCheckTag(tag, isk, inputs.sid, fromHex(Ya), utf8('ADb'))).toBe(false)
    expect(await cpaceCheckTag(tag, new Uint8Array(64), inputs.sid, fromHex(Ya), utf8('ADa'))).toBe(false)
  })
})

describe('the confirmation tag', () => {
  it('is HMAC-SHA-512 under SHA-512("CPaceMac" || sid || ISK), over the share and its data (draft section 9.4)', async () => {
    const isk = fromHex(ISK)
    const macKey = createHash('sha512')
      .update(Buffer.concat([Buffer.from('CPaceMac'), inputs.sid, isk]))
      .digest()
    const expected = createHmac('sha512', macKey)
      .update(lvCat(fromHex(Ya), utf8('ADa')))
      .digest('hex')
    expect(toHex(await cpaceTag(isk, inputs.sid, fromHex(Ya), utf8('ADa')))).toBe(expected)
  })
})
