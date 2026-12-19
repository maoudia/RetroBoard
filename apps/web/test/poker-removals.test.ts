import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * What the poker code built instead of reusing is gone (change poker-in-retroboard, D1 to D15, task 8.4): the files are deleted and nothing
 * names their testids or storage slots. `PokerBar.vue` (D5) goes with task 5.5 and is the one removal still open, listed in `OPEN`.
 */
const app = join(__dirname, '..', 'app')
const OPEN = ['components/poker/PokerBar.vue']
const GONE = [
  'components/poker/PokerMenu.vue',
  'components/poker/RoomBar.vue',
  'components/poker/InviteSheet.vue',
  'components/poker/CardDistribution.vue',
  'components/poker/ConsensusMeter.vue',
  'poker/media.ts',
]
const FORBIDDEN = [
  'retroboard:poker:name',
  'retroboard:poker:deck',
  'retroboard:poker:hue',
  'boards-poker',
  'library-poker',
  'nav-poker',
  'useMedia',
]

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? sources(p) : /\.(vue|ts)$/.test(n) ? [p] : []
  })
}

describe('the duplicates of the poker code are removed', () => {
  it.each(GONE)('%s is deleted', (f) => expect(existsSync(join(app, f))).toBe(false))
  it('lists as open only what task 5.5 still owes', () => {
    for (const f of OPEN) expect(existsSync(join(app, f))).toBe(true)
  })
  it('has no clear-text slot, entry button or local media query left in the application', () => {
    const files = sources(app)
    for (const word of FORBIDDEN) {
      const hits = files.filter((f) => readFileSync(f, 'utf8').includes(word)).map((f) => f.slice(app.length))
      expect(hits, word).toEqual([])
    }
  })
  it('has no variant switch of its own in the poker code', () => {
    const own = sources(app).filter((f) => /\/(poker|components\/poker|pages\/poker)\//.test(f))
    expect(own.filter((f) => readFileSync(f, 'utf8').includes('dataset.variant'))).toEqual([])
  })
  it('has no poker socket of its own: the client holds no WebSocket', () => {
    expect(readFileSync(join(app, 'poker/client.ts'), 'utf8')).not.toMatch(/new WebSocket|setInterval/)
  })
})
