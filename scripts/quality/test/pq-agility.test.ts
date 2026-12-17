import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { isKnownSuite, UnknownSuiteError } from '../../../packages/crypto/src'
import { describe, expect, it } from 'vitest'

/**
 * Crypto agility (change post-quantum-encryption, task 6.3): a post-quantum algorithm is named in the registry and in the two modules that
 * implement a suite (`suite.ts`, `kem.ts`, `sig.ts`) and nowhere else, so a new suite is one new row and one new implementation file.
 * Comments are not code (the scan reads code lines only) and the copy in `packages/i18n` names the algorithms for readers.
 */
const root = join(__dirname, '..', '..', '..')
const ALLOWED = new Set(['packages/crypto/src/suite.ts', 'packages/crypto/src/kem.ts', 'packages/crypto/src/sig.ts'])
const NAMES = /noble\/post-quantum|\bml_(kem|dsa)\w*|'ML-(KEM|DSA)[^']*'|"ML-(KEM|DSA)[^"]*"/
const SKIP = /(^|\/)(node_modules|\.nuxt|\.output|dist|test|tests|i18n)(\/|$)/

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (SKIP.test(relative(root, path))) return []
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|vue|mjs)$/.test(name) ? [path] : []
  })

const code = (text: string): string[] => text.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
/** The files among `files` (path to text) that name a post-quantum algorithm in code while not being in the registry. */
export const violations = (files: Record<string, string>): string[] =>
  Object.entries(files)
    .filter(([path, text]) => !ALLOWED.has(path) && code(text).some((l) => NAMES.test(l)))
    .map(([path]) => path)

describe('crypto agility', () => {
  it('names no post-quantum algorithm outside the registry and the suite modules', () => {
    const files = Object.fromEntries(
      ['apps/web/app', 'apps/relay/src', 'packages']
        .flatMap((d) => walk(join(root, d)))
        .map((p) => [relative(root, p), readFileSync(p, 'utf8')]),
    )
    expect(violations(files)).toEqual([])
  })

  it('fails on a planted violation and ignores a comment', () => {
    expect(violations({ 'apps/web/app/x.ts': "import { ml_kem1024 } from '@noble/post-quantum/ml-kem'" })).toEqual([
      'apps/web/app/x.ts',
    ])
    expect(violations({ 'apps/web/app/y.ts': "const a = 'ML-DSA-65'" })).toEqual(['apps/web/app/y.ts'])
    expect(
      violations({
        'apps/web/app/z.ts': '// ml_kem1024 is explained here',
        'packages/crypto/src/kem.ts': 'ml_kem1024',
      }),
    ).toEqual([])
  })

  it('refuses a data set of a fictitious suite with the update message', () => {
    expect(isKnownSuite(2)).toBe(false)
    expect(new UnknownSuiteError(2).message).toBe('unknown cryptographic suite 2: update the app')
  })
})
