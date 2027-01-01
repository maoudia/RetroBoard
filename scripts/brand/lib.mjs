// Shared by `pnpm brand:render` and scripts/brand/test/renders.test.ts (change brand-identity): what the renders are made from.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

/** The SVG and text sources every render depends on; a change to one makes the renders stale. */
export const SOURCES = [
  'docs/brand/mark.svg',
  'docs/brand/favicon.svg',
  'docs/brand/og-template.svg',
  'docs/brand/lockup.svg',
  'docs/brand/mark-mono.svg',
  'docs/brand/lockup-mono.svg',
  'packages/themes/src/studio.ts',
  'packages/i18n/src/en/common.ts',
]

/** Share-image copy per language: the signature of docs/brand.md and the privacy line. */
export const PRIVACY = { fr: 'Chiffré de bout en bout. Sans compte.', en: 'End-to-end encrypted. No account.' }

export const sha = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16)

/** `{ file: hash }` of every source, plus the signature and privacy texts under `text:`. */
export function sourceHashes() {
  const out = {}
  for (const f of SOURCES) out[f] = sha(readFileSync(f))
  out['text:share'] = sha(JSON.stringify([signatures(), PRIVACY]))
  return out
}

/** The signatures of the charter table (`| fr | ... |`, `| en | ... |`). */
export function signatures() {
  const md = readFileSync('docs/brand.md', 'utf8')
  const pick = (lang) => md.match(new RegExp(`^\\| ${lang} \\| (.+?) \\|$`, 'm'))?.[1]
  return { fr: pick('fr'), en: pick('en') }
}

/** The product name (`brand.name`) and the accent of the Studio theme, read as text: the script runs in plain node. */
export const brandName = () =>
  readFileSync('packages/i18n/src/en/common.ts', 'utf8').match(/'brand\.name': '([^']+)'/)?.[1]
export const accent = () =>
  readFileSync('packages/themes/src/studio.ts', 'utf8').match(/accent: '(#[0-9a-f]{6})'/i)?.[1]

/** The files `pnpm brand:render` writes, with their size in pixels. */
export const RENDERS = {
  'apps/web/public/apple-touch-icon.png': [180, 180],
  'apps/web/public/icon-192.png': [192, 192],
  'apps/web/public/icon-512.png': [512, 512],
  'apps/web/public/icon-maskable-512.png': [512, 512],
  'apps/web/public/og/fr.png': [1200, 630],
  'apps/web/public/og/en.png': [1200, 630],
  'docs/brand/social-banner.png': [1280, 640],
  'docs/brand/mark-light.png': [512, 512],
  'docs/brand/mark-dark.png': [512, 512],
  'docs/brand/mark-mono.png': [512, 512],
  'docs/brand/lockup-light.png': [696, 160],
  'docs/brand/lockup-dark.png': [696, 160],
  'docs/brand/lockup-mono.png': [696, 160],
}
/** Guide pictures copied into the press kit (`docs/brand/screenshots/<name>-<variant>.webp`, English). */
export const SCREENSHOTS = ['create-form', 'invite-share', 'actions-drawer']
export const VARIANTS = ['light', 'dark']

/** The files of docs/brand/ the brand kit page (/brand) offers, copied under apps/web/public/brand/. */
export const PUBLISHED = [
  'mark.svg',
  'mark-mono.svg',
  'lockup.svg',
  'lockup-mono.svg',
  'favicon.svg',
  'mark-light.png',
  'mark-mono.png',
  'lockup-light.png',
  'lockup-mono.png',
  'social-banner.png',
]

/** Written by the script too, but not PNGs of a fixed size. */
export const OTHER_OUTPUTS = [
  ...PUBLISHED.map((f) => `apps/web/public/brand/${f}`),
  'apps/web/public/brand/icon-512.png',
  'apps/web/public/favicon.svg',
  'apps/web/public/favicon.ico',
  'apps/web/public/manifest.webmanifest',
]
