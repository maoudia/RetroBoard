/**
 * The cryptography of a device pairing (change sync-ux, group 5): CPace for the key, one AES-GCM key per direction derived
 * from it. The relay and anyone listening see shares and sealed boxes only.
 */
import type { PairingCryptoPort, PairingKeys, PairingRole } from '@retroboard/application'
import {
  type Bytes,
  cpaceCheckTag,
  cpaceKey,
  cpaceShare,
  cpaceTag,
  fromBase64Url,
  fromUtf8,
  hkdf,
  open,
  randomBytes,
  seal,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'

const VERSION = 'retroboard-pair/1'
/** The initiator of CPace is the device that typed the code. */
const AD: Record<PairingRole, string> = { joiner: 'joiner', issuer: 'issuer' }
const other = (role: PairingRole): PairingRole => (role === 'joiner' ? 'issuer' : 'joiner')

async function keysFor(isk: Bytes, sid: Bytes, role: PairingRole, mine: Bytes, theirs: Bytes): Promise<PairingKeys> {
  const key = (sender: PairingRole) => hkdf(isk, utf8(VERSION), utf8(sender))
  const [out, into] = await Promise.all([key(role), key(other(role))])
  const aad = (sender: PairingRole, seq: number) => utf8(`${VERSION}|${sender}|${seq}`)
  return {
    tag: async () => toBase64Url(await cpaceTag(isk, sid, mine, utf8(AD[role]))),
    check: async (tag) => {
      const bytes = fromBase64Url(tag)
      return !!bytes && cpaceCheckTag(bytes, isk, sid, theirs, utf8(AD[other(role)]))
    },
    seal: async (seq, text) => toBase64Url(await seal(out, utf8(text), aad(role, seq))),
    open: async (seq, box) => {
      const bytes = fromBase64Url(box)
      const plain = bytes && (await open(into, bytes, aad(other(role), seq)))
      return plain ? fromUtf8(plain) : null
    },
  }
}

export const pairingCrypto: PairingCryptoPort = {
  sid: () => toBase64Url(randomBytes(16)),
  async start({ secret, channel, sid, role }) {
    const sidBytes = fromBase64Url(sid) ?? new Uint8Array(0)
    const mine = await cpaceShare({ prs: utf8(secret), ci: utf8(`${VERSION}|${channel}`), sid: sidBytes })
    return {
      share: toBase64Url(mine.share),
      async finish(peerShare) {
        const theirs = fromBase64Url(peerShare)
        if (!theirs) return null
        const initiator = role === 'joiner'
        const isk = await cpaceKey(mine.scalar, theirs, {
          sid: sidBytes,
          ya: initiator ? mine.share : theirs,
          ada: utf8(AD.joiner),
          yb: initiator ? theirs : mine.share,
          adb: utf8(AD.issuer),
        })
        return isk && keysFor(isk, sidBytes, role, mine.share, theirs)
      },
    }
  },
}
