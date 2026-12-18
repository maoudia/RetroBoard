#!/usr/bin/env node
/**
 * Cold open of a long board whose events are hybrid-signed (change post-quantum-encryption, task 2.5, design "Proving no degradation"):
 * verifies 3,000 events with a pool of Web Workers in headless Chromium, with the CPU of the page throttled 1x, 4x and 6x, and records how long
 * the page's own thread was blocked (the longest gap between two animation frames) and the total time. The throttle slows the page, not its
 * workers, so the totals are the speed of this machine; the frame gap is what a phone-class main thread shows while the pool works.
 * Usage: node quality/pq-coldopen.mjs [--events 3000]   Exit code 1 when a frame gap of the pooled run exceeds the budget.
 * A real phone is measured by opening the same bundle in its browser (docs/owner-checks.md); the throttled figures are the stand-in.
 */
import { build } from 'esbuild'
import { chromium } from '@playwright/test'

/** The longest the page may be blocked while the pool verifies: three frames at 60 Hz, as the contract says "under 50 ms". */
export const FRAME_BUDGET_MS = 50
const EVENTS = Number(process.argv[process.argv.indexOf('--events') + 1]) || 3000
const DISTINCT = 24
const resolveDir = new URL('../packages/crypto/', import.meta.url).pathname
const bundle = async (code, platform = 'browser') =>
  (
    await build({
      stdin: { contents: code, resolveDir },
      bundle: true,
      minify: true,
      write: false,
      format: 'iife',
      platform,
      logLevel: 'silent',
    })
  ).outputFiles[0].text

// Distinct signed events, made once here and repeated to the size of a long board (a verifier does the same work for a repeat).
const signing = await bundle(
  `import { hybridSigningKeys, signHybrid, utf8, toBase64Url } from './src/index.ts'
   globalThis.make = async (n) => Promise.all(Array.from({ length: n }, async (_, i) => {
     const k = await hybridSigningKeys(Uint8Array.from({ length: 32 }, (_, j) => (i * 13 + j * 7 + 1) & 255), 'event')
     const m = utf8('rb/event/v1\\nroom\\n{"i":' + i + '}'); const s = await signHybrid(k, m)
     return { id: k.id, sig: toBase64Url(s.signature), proof: toBase64Url(s.proof), msg: toBase64Url(m) } }))`,
  'node',
)
const holder = { ...globalThis, crypto: globalThis.crypto }
new Function('globalThis', signing)(holder)
const fixture = await holder.make(DISTINCT)

const worker = await bundle(
  `import { verifyHybridHere, fromBase64Url, utf8 } from './src/index.ts'
   self.onmessage = async ({ data: { n, id, sig, proof, msg } }) => self.postMessage({ n, ok: await verifyHybridHere(id, fromBase64Url(sig), fromBase64Url(proof), fromBase64Url(msg)) })`,
)
const page = `
  const { worker, fixture, events, pool } = window.__in
  const url = URL.createObjectURL(new Blob([worker], { type: 'text/javascript' }))
  const frames = []
  let last = performance.now(), running = true
  const tick = (t) => { frames.push(t - last); last = t; if (running) requestAnimationFrame(tick) }
  const run = (workers) => new Promise((resolve) => {
    frames.length = 0; last = performance.now(); running = true; requestAnimationFrame(tick)
    const t0 = performance.now(); let done = 0, bad = 0, sent = 0
    const ws = Array.from({ length: workers }, () => new Worker(url))
    const next = (w) => { if (sent < events) { w.postMessage({ n: sent, ...fixture[sent % fixture.length] }); sent++ } }
    for (const w of ws) { w.onmessage = ({ data }) => { if (!data.ok) bad++; if (++done === events) { running = false; ws.forEach((x) => x.terminate()); resolve({ ms: Math.round(performance.now() - t0), maxFrameGapMs: Math.round(Math.max(...frames)), bad }) } else next(w) }; next(w); next(w) }
  })
  window.__run = run
`
const results = {}
const browser = await chromium.launch()
try {
  for (const rate of [1, 4, 6]) {
    const p = await browser.newPage()
    const cdp = await p.context().newCDPSession(p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    // WebCrypto needs a secure context: localhost is one, and the route serves an empty page there.
    await p.route('http://localhost/', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>cold open</title>' }),
    )
    await p.goto('http://localhost/')
    await p.evaluate(`window.__in = ${JSON.stringify({ worker, fixture, events: EVENTS, pool: 3 })}`)
    await p.addScriptTag({ content: page })
    results[`pool of 3 workers, ${rate}x`] = await p.evaluate(() => window.__run(3))
    results[`one worker, ${rate}x`] = await p.evaluate(() => window.__run(1))
    await p.close()
  }
} finally {
  await browser.close()
}
console.log(`cold open, ${EVENTS} hybrid-signed events (Ed25519 + ML-DSA-65):`)
for (const [k, r] of Object.entries(results))
  console.log(
    `  ${k.padEnd(26)} total ${String(r.ms).padStart(6)} ms, longest gap between frames ${String(r.maxFrameGapMs).padStart(4)} ms, refused ${r.bad}`,
  )
const worst = Math.max(...Object.values(results).map((r) => r.maxFrameGapMs))
if (Object.values(results).some((r) => r.bad > 0) || worst > FRAME_BUDGET_MS) {
  console.error(`frame gap ${worst} ms (budget ${FRAME_BUDGET_MS} ms) or a refused event`)
  process.exit(1)
}
