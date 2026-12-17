#!/usr/bin/env node
/**
 * Cost of the post-quantum suite on this machine and on a throttled Chromium that stands in for a mid-range phone
 * (change post-quantum-encryption, tasks 1.2 and 1.9, design "Proving no degradation").
 * Usage: node quality/pq-benchmark.mjs [--write]   (--write refreshes quality/pq-benchmark.json)
 *
 * It bundles a small page that runs the algorithms of @noble/post-quantum and @noble/curves, runs it in Node and in Chromium with the CPU throttled
 * 4x and 6x through the DevTools protocol, and compares the medians with the thresholds of the contract below. A real phone is measured by opening the
 * same bundle in its browser (docs/owner-checks.md); until then the throttled figures are the stand-in. Exit code 1 when a threshold is exceeded.
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'

/** The no-degradation contract (milliseconds, median). Raising one is the owner's decision, recorded in this file's history. */
export const THRESHOLDS = {
  /** keygen + encapsulate + decapsulate of ML-KEM-1024 and the X25519 half: one hand-off, at 6x throttle. */
  handoffMsAt6x: 250,
  /** the hybrid key of a session (X25519 + ML-KEM-1024 keygen), at 4x throttle, computed while the socket connects. */
  sessionKeyMsAt4x: 100,
}

const BENCH = `
import { ml_kem1024, ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { ml_dsa44, ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js'
import { ed25519, x25519 } from '@noble/curves/ed25519.js'
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const time = (n, f) => { f(); const ts = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(); ts.push(performance.now() - t) } return Math.round(median(ts) * 100) / 100 }
const seed = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255)
const kem = (k, n) => { const { publicKey, secretKey } = k.keygen(seed(64)); const { cipherText } = k.encapsulate(publicKey); return {
  keygen: time(n, () => k.keygen(seed(64))), encaps: time(n, () => k.encapsulate(publicKey)), decaps: time(n, () => k.decapsulate(cipherText, secretKey)) } }
const dsa = (d, n) => { const { publicKey, secretKey } = d.keygen(seed(32)); const m = seed(200); const s = d.sign(m, secretKey); return {
  keygen: time(n, () => d.keygen(seed(32))), sign: time(n, () => d.sign(m, secretKey)), verify: time(n, () => d.verify(s, m, publicKey)) } }
export function run(n = 15) {
  const xk = x25519.keygen(seed(32)); const edSecret = seed(32); const edPub = ed25519.getPublicKey(edSecret); const m = seed(200); const sig = ed25519.sign(m, edSecret)
  const r = {
    x25519: { keygen: time(n, () => x25519.getPublicKey(seed(32))), shared: time(n, () => x25519.getSharedSecret(xk.secretKey, xk.publicKey)) },
    ed25519: { sign: time(n, () => ed25519.sign(m, edSecret)), verify: time(n, () => ed25519.verify(sig, m, edPub)) },
    mlkem1024: kem(ml_kem1024, n), mlkem768: kem(ml_kem768, n),
    mldsa44: dsa(ml_dsa44, n), mldsa65: dsa(ml_dsa65, n), mldsa87: dsa(ml_dsa87, n),
  }
  const x = r.x25519.keygen + r.x25519.shared
  r.derived = { handoffMs: Math.round((r.mlkem1024.keygen + r.mlkem1024.encaps + r.mlkem1024.decaps + 2 * x) * 100) / 100, sessionKeyMs: Math.round((r.mlkem1024.keygen + r.x25519.keygen) * 100) / 100 }
  return r
}
globalThis.__bench = run
`

const dir = mkdtempSync(join(tmpdir(), 'pq-bench-'))
const entry = join(dir, 'bench.js')
writeFileSync(entry, BENCH)
const resolveDir = new URL('../packages/crypto/', import.meta.url).pathname
const bundle = async (code, format) =>
  (
    await build({
      stdin: { contents: code, resolveDir },
      bundle: true,
      minify: true,
      write: false,
      format,
      platform: format === 'esm' ? 'node' : 'browser',
      logLevel: 'silent',
    })
  ).outputFiles[0].text

const sizes = {}
for (const [name, imports] of Object.entries({
  mlkem1024: "import { ml_kem1024 } from '@noble/post-quantum/ml-kem.js'; globalThis.x = ml_kem1024",
  mldsa65: "import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'; globalThis.x = ml_dsa65",
  mldsa87: "import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js'; globalThis.x = ml_dsa87",
}))
  sizes[name] = Math.round(gzipSync(await bundle(imports, 'iife')).length / 102.4) / 10

const iife = await bundle(BENCH, 'iife')
const nodeRun = new Function('globalThis', `${iife}; return globalThis.__bench()`)({ ...globalThis, performance })
const results = { node: nodeRun }

const browser = await chromium.launch()
try {
  for (const rate of [1, 4, 6]) {
    const page = await browser.newPage()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    await page.addScriptTag({ content: iife })
    results[`chromium${rate === 1 ? '' : `x${rate}`}`] = await page.evaluate(() => globalThis.__bench())
    await page.close()
  }
} finally {
  await browser.close()
}

const check = {
  handoffAt6x: { ms: results.chromiumx6.derived.handoffMs, limit: THRESHOLDS.handoffMsAt6x },
  sessionKeyAt4x: { ms: results.chromiumx4.derived.sessionKeyMs, limit: THRESHOLDS.sessionKeyMsAt4x },
}
for (const c of Object.values(check)) c.ok = c.ms <= c.limit
const out = {
  comment:
    'Median milliseconds per operation. node = this machine; chromium, chromiumx4, chromiumx6 = headless Chromium with the CPU throttled 1x, 4x, 6x (a mid-range phone stand-in; measure a real phone and add a "phone" entry). gzipKb = size of each algorithm bundled alone. Regenerate with: node quality/pq-benchmark.mjs --write',
  date: new Date().toISOString().slice(0, 10),
  library: '@noble/post-quantum 0.7.1',
  thresholds: THRESHOLDS,
  check,
  gzipKb: sizes,
  ...results,
}
for (const [k, c] of Object.entries(check))
  console.log(`${k.padEnd(16)} ${c.ms} ms (limit ${c.limit}) ${c.ok ? 'ok' : 'OVER'}`)
console.log(
  `node: hand-off ${results.node.derived.handoffMs} ms, session key ${results.node.derived.sessionKeyMs} ms; ML-KEM-1024 ${sizes.mlkem1024} kB gzip, ML-DSA-65 ${sizes.mldsa65} kB, ML-DSA-87 ${sizes.mldsa87} kB`,
)
if (process.argv.includes('--write'))
  writeFileSync(new URL('./pq-benchmark.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
if (Object.values(check).some((c) => !c.ok)) process.exit(1)
