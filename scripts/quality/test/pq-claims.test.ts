import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { POST_QUANTUM_SHIPPED, SUITES } from '../../../packages/crypto/src'
import { describe, expect, it } from 'vitest'

/**
 * The claims guard (change post-quantum-encryption, spec "Claims match the shipped crypto"): the words "post-quantum" and "post-quantique" appear only
 * in the files the claims register lists, and what renders them is gated by the build flag. A sentence cannot be added anywhere else without
 * being written down next to the code and the test that make it true.
 */
const root = join(__dirname, '..', '..', '..')
const REGISTER = join(root, 'docs', 'security', 'post-quantum.md')
const WORDS = /post-quantum|post-quantique|postquantum|postquantique/i
const SKIP_DIR =
  /(^|\/)(node_modules|\.nuxt|\.output|dist|\.git|test|tests|openspec|adr|archive|reports|test-results)(\/|$)/

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (SKIP_DIR.test(relative(root, path))) return []
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

const claimFiles = (): string[] => {
  const roots = ['apps/web/app', 'packages/i18n/src', 'docs/user-guide', 'docs/security'].map((p) => join(root, p))
  const files = [...roots.flatMap(walk), join(root, 'README.md')]
  return (
    files
      // User-facing text only: templates, the string tables and the documents (a code comment is not a claim).
      .filter(
        (f) =>
          (/\.(vue|md)$/.test(f) || /packages\/i18n\/src\/(?:\w+\/)?\w+\.ts$/.test(f)) &&
          f !== REGISTER &&
          WORDS.test(readFileSync(f, 'utf8')),
      )
      .map((f) => relative(root, f))
      .sort()
  )
}

const listed = (): string[] => {
  const text = readFileSync(REGISTER, 'utf8')
  const from = text.indexOf('## Where the claim appears')
  return [...text.slice(from).matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]!).sort()
}

describe('the post-quantum claims register', () => {
  it('lists every file that makes the claim, and every listed file makes it', () => {
    expect(claimFiles()).toEqual(listed())
  })

  it('names code and tests that exist for every claim', () => {
    const table = readFileSync(REGISTER, 'utf8').split('## The library')[0]!
    const paths = [...table.matchAll(/`((?:apps|packages)\/[^`]+\.(?:ts|vue))/g)].map((m) => m[1]!)
    expect(paths.length).toBeGreaterThan(12)
    for (const p of new Set(paths)) expect(existsSync(join(root, p)), p).toBe(true)
  })

  it('is true: the build ships the suite, and the flag is what the pages render on', () => {
    expect(POST_QUANTUM_SHIPPED).toBe(true)
    expect(SUITES[1].kem).toBe('X25519 + ML-KEM-1024')
    // The facilitator authority is hybrid-signed (ML-DSA-87), and so are the events of a board whose genesis declares it (ML-DSA-65); the copy says so only there (checked below).
    expect(SUITES[1].signature).toBe(
      'Ed25519 + ML-DSA-87 (facilitator authority), Ed25519 + ML-DSA-65 (events, when the genesis declares it)',
    )
    for (const rel of ['apps/web/app/pages/index.vue', 'apps/web/app/components/EncryptionBadge.vue']) {
      const source = readFileSync(join(root, rel), 'utf8')
      expect(source, rel).toContain('POST_QUANTUM_SHIPPED')
    }
  })

  it('never claims post-quantum signatures, vaults or old boards in the copy', () => {
    const en = walk(join(root, 'packages/i18n/src/en'))
      .concat(join(root, 'packages/i18n/src/security.ts'))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
    const lines = en.split('\n').filter((l) => /'(landing\.pq|crypto\.pq|security)\./.test(l))
    expect(lines.length).toBeGreaterThan(30)
    // Signatures are claimed in two places only, and both are gated: the shield reads the floor the genesis declared, the security row says "a board whose own start declares it".
    const gated = (l: string) => /'crypto\.pq\.eventsSigned'|'security\.row\.sign\./.test(l)
    for (const l of lines.filter((l) => !gated(l))) expect(l).not.toMatch(/post-quantum (signature|vault|sync)/i)
    expect(en).toContain("'security.row.sign.status':\n    'Post-quantum on a board whose own start declares it")
    const badge = readFileSync(join(root, 'apps/web/app/components/EncryptionBadge.vue'), 'utf8')
    expect(badge).toMatch(/snapshot\?\.floor === 3\s*\?\s*'crypto\.pq\.eventsSigned'/)
  })
})
