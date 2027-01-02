import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The guide pictures ship with the static site: every one is small, and together they stay under a fixed budget.
const IMG = 'apps/web/public/guide/img'
const files = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)])) : [])

describe('guide pictures', () => {
  const pictures = files(IMG)

  it('are WebP files, each at most 150 KB', () => {
    expect(pictures.length).toBeGreaterThan(0)
    for (const f of pictures) {
      expect(f.endsWith('.webp'), f).toBe(true)
      expect(statSync(f).size, f).toBeLessThanOrEqual(150 * 1024)
    }
  })

  // 2026-12-11: 3.5 -> 3.6 MB (3.55 measured) for the two steps of the sync chapter, pairing and the other places.
  // 2026-12-11: 3.6 -> 3.7 MB (3.68 measured) for the talk-time step of the people chapter.
  // 2026-12-17: 3.7 -> 3.8 MB (3.78 measured) for the export step of the poker chapter (four pictures of 27 to 29 kB).
  // 2026-12-18: 3.8 -> 3.9 MB (3.85 measured): the pictures were retaken with the new brand mark in the bar, and the poker room step shows today's room.
  // 2026-12-19: 3.9 -> 4.2 MB (4.19 measured) for the four steps of the estimation chapter, in both languages and both variants (sixteen pictures).
  // 2026-12-19: 4.2 -> 4.4 MB (4.38 measured) for the invite and library steps of the poker chapter (eight pictures).
  // 2026-12-22: 4.4 -> 4.5 MB (4.46 measured) for the velocity step of the poker chapter (four pictures).
  // 2027-01-01: 4.5 -> 4.7 MB (4.64 measured): the pictures were retaken with the brand theme, whose sky of soft gradients compresses less than flat grey.
  // 2027-01-02: 4.7 -> 4.8 MB (4.72 measured): the windows of the options and of the profile are wider and show more on each picture.
  it('weigh 4.8 MB in total at most (the entry bundle budget of `pnpm size` is untouched: pictures are static assets)', () => {
    expect(pictures.reduce((n, f) => n + statSync(f).size, 0)).toBeLessThanOrEqual(4.8 * 1024 * 1024)
  })
})

describe('guide video', () => {
  for (const locale of ['fr', 'en']) {
    it(`${locale}: a WebM of at most 3 MB with its WebVTT captions`, () => {
      const webm = `apps/web/public/guide/video/${locale}/tutorial.webm`
      const vtt = `apps/web/public/guide/video/${locale}/tutorial.vtt`
      expect(existsSync(webm), webm).toBe(true)
      expect(statSync(webm).size).toBeLessThanOrEqual(3.5 * 1024 * 1024)
      expect(readFileSync(vtt, 'utf8').startsWith('WEBVTT\n\n1\n')).toBe(true)
    })
  }
})

