#!/usr/bin/env node
// `pnpm brand:render` (change brand-identity): renders the icon kit, the share images and the press-kit PNGs from the SVG
// sources of docs/brand/, and records the hash of every source in docs/brand/renders.json (scripts/brand/test/renders.test.ts
// fails when a source changed and the renders did not). Needs the Playwright Chromium; nothing of it ships.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from '@playwright/test'
import { accent, brandName, PRIVACY, RENDERS, SCREENSHOTS, signatures, sourceHashes, VARIANTS } from './lib.mjs'

const read = (f) => readFileSync(f, 'utf8')
const write = (f, data) => {
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, data)
}
const font = readFileSync(
  'apps/web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
).toString('base64')
const FACE = `@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${font}) format('woff2')}`
const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** Marks recoloured for a dark ground (docs/brand.md): the bars take their dark-variant values, the ink of the wordmark turns white. */
const DARK = { '#0F766E': '#2DD4BF', '#14B8A6': '#5EEAD4', '#FF6B57': '#FF8A78', '#0B1F1D': '#FFFFFF' }
const onDark = (svg) => Object.entries(DARK).reduce((out, [from, to]) => out.replaceAll(`"${from}"`, `"${to}"`), svg)
const DEEP = '#0B1F1D'

/** The signature on two balanced lines, as `tspan`s of the template. */
function signatureLines(text) {
  const words = text.split(' ')
  let best = 1
  let gap = Infinity
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length)
    if (d < gap) [best, gap] = [i, d]
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
    .map((l, i) => `<tspan x="80" dy="${i === 0 ? 0 : '1.12em'}">${escapeXml(l)}</tspan>`)
    .join('')
}

function shareSvg(lang) {
  return read('docs/brand/og-template.svg')
    .replaceAll('{title}', escapeXml(brandName()))
    .replace('{signature}', signatureLines(signatures()[lang]))
    .replace('{privacy}', escapeXml(PRIVACY[lang]))
}

/** A PNG of the SVG at `width` x `height` on a transparent (or `ground`) page. */
async function shot(browser, svg, [width, height], { ground = 'transparent', scheme = 'light', scale = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme })
  await page.setContent(
    `<style>${FACE}html,body{margin:0;background:${ground}}svg{display:block;width:${width * scale}px;height:${height * scale}px}</style>${svg}`,
  )
  await page.evaluate(() => document.fonts.ready)
  const png = await page.screenshot({ omitBackground: ground === 'transparent', clip: { x: 0, y: 0, width, height } })
  await page.close()
  return png
}

/** The tile of the installed icon: full bleed Deep ground, the three bars of the app icon at `scale` (the maskable one keeps them inside the 80 percent safe zone). */
const tile = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><rect width="72" height="72" fill="${DEEP}"/><g transform="translate(36 36) scale(${scale}) translate(-36 -36)"><rect x="16" y="33" width="11" height="24" rx="4" fill="#2DD4BF"/><rect x="30.5" y="15" width="11" height="42" rx="4" fill="#5EEAD4"/><rect x="45" y="25" width="11" height="32" rx="4" fill="#FF8A78"/></g></svg>`

/** A one-image ICO holding a PNG (supported since Windows Vista and by every browser). */
function ico(png, size) {
  const head = Buffer.alloc(22)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(1, 4)
  head[6] = size
  head[7] = size
  head.writeUInt16LE(1, 10)
  head.writeUInt16LE(32, 12)
  head.writeUInt32LE(png.length, 14)
  head.writeUInt32LE(22, 18)
  return Buffer.concat([head, png])
}

const browser = await chromium.launch()
try {
  const fav = read('docs/brand/favicon.svg')
  write('apps/web/public/favicon.svg', fav)
  const roundedPng = (size) => shot(browser, fav, [size, size])
  write('apps/web/public/favicon.ico', ico(await roundedPng(32), 32))
  write('apps/web/public/icon-192.png', await roundedPng(192))
  write('apps/web/public/icon-512.png', await roundedPng(512))
  write('apps/web/public/apple-touch-icon.png', await shot(browser, tile(1.15), [180, 180]))
  write('apps/web/public/icon-maskable-512.png', await shot(browser, tile(0.95), [512, 512]))

  for (const lang of ['fr', 'en'])
    write(`apps/web/public/og/${lang}.png`, await shot(browser, shareSvg(lang), [1200, 630], { ground: '#f4f4f6' }))
  // The GitHub banner is the English share image centred on a 1280 x 640 ground.
  const banner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640"><rect width="1280" height="640" fill="#f4f4f6"/><g transform="translate(40 5)">${shareSvg(
    'en',
  )
    .replace(/^<svg[^>]*>/, '')
    .replace('</svg>', '')}</g></svg>`
  write('docs/brand/social-banner.png', await shot(browser, banner, [1280, 640], { ground: '#f4f4f6' }))

  const mark = read('docs/brand/mark.svg')
  const lockup = read('docs/brand/lockup.svg')
  const mono = read('docs/brand/mark-mono.svg')
  const lockupMono = read('docs/brand/lockup-mono.svg')
  write('docs/brand/mark-light.png', await shot(browser, mark, [512, 512]))
  write('docs/brand/mark-dark.png', await shot(browser, onDark(mark), [512, 512]))
  write('docs/brand/mark-mono.png', await shot(browser, mono, [512, 512]))
  write('docs/brand/lockup-light.png', await shot(browser, lockup, [736, 160]))
  write('docs/brand/lockup-dark.png', await shot(browser, onDark(lockup), [736, 160]))
  write('docs/brand/lockup-mono.png', await shot(browser, lockupMono, [736, 160]))
} finally {
  await browser.close()
}

// The press-kit screenshots are the guide pictures of the real app (docs/brand.md), copied, not retaken.
mkdirSync('docs/brand/screenshots', { recursive: true })
for (const name of SCREENSHOTS)
  for (const variant of VARIANTS)
    copyFileSync(
      `apps/web/public/guide/img/en/${variant}/${name}.webp`,
      `docs/brand/screenshots/${name}-${variant}.webp`,
    )

const manifest = JSON.parse(read('apps/web/public/manifest.webmanifest'))
manifest.name = brandName()
manifest.short_name = brandName()
manifest.theme_color = accent()
write('apps/web/public/manifest.webmanifest', `${JSON.stringify(manifest, null, 2)}\n`)

write(
  'docs/brand/renders.json',
  `${JSON.stringify({ sources: sourceHashes(), renders: Object.keys(RENDERS).sort() }, null, 2)}\n`,
)
console.log(
  `brand:render wrote ${Object.keys(RENDERS).length} PNG renders, favicon.svg, favicon.ico, the manifest and docs/brand/renders.json`,
)
