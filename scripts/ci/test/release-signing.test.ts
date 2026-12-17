import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const workflow = readFileSync(fileURLToPath(new URL('../../../.github/workflows/release.yml', import.meta.url)), 'utf8')
const filter = /jq -er '([^']*Signature[^']*)'/.exec(workflow)?.[1] ?? ''
const read = (bundle: object) => spawnSync('jq', ['-er', filter], { input: JSON.stringify(bundle), encoding: 'utf8' })

describe('detached signature of the release assets (openspec fix-release-jobs)', () => {
  it('reads the signature of a sigstore bundle, as cosign 3 writes it', () => {
    const bundle = {
      mediaType: 'application/vnd.dev.sigstore.bundle.v0.3+json',
      messageSignature: { messageDigest: { algorithm: 'SHA2_256', digest: 'ZGln' }, signature: 'c2ln' },
    }
    expect(read(bundle).stdout.trim()).toBe('c2ln')
  })

  it('reads the signature of the older cosign bundle', () => {
    expect(read({ base64Signature: 'b2xk' }).stdout.trim()).toBe('b2xk')
  })

  it('fails on a bundle without a signature', () => {
    expect(read({}).status).toBe(1)
  })
})
