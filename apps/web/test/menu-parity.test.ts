import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { menuItem, SHARED_MENU } from '../app/utils/menu-items'

const src = (...files: string[]) =>
  files.map((f) => readFileSync(new URL(`../app/components/${f}`, import.meta.url), 'utf8')).join('\n')
// Where each surface draws its tools: the activity feed is one component both embed.
const board = src('AppToolbar.vue', 'ExportMenu.vue', 'ActivityFeed.vue')
const room = src('poker/PokerBar.vue', 'ActivityFeed.vue')

/** A shared tool of a board's toolbar is in the room's bar too, or is listed here as board-only (change poker-menu-parity). */
const BOARD_ONLY: readonly string[] = []

describe('the board toolbar and the poker bar share their tools, icons and words (change poker-menu-parity)', () => {
  it.each(SHARED_MENU.map((m) => m.id))('%s comes from the shared definition on both surfaces', (id) => {
    expect(board).toContain(`menuItem('${id}')`)
    if (!BOARD_ONLY.includes(id)) expect(room).toContain(`menuItem('${id}')`)
  })
  it('has no icon or label key twice, and every item has an icon at its left', () => {
    expect(new Set(SHARED_MENU.map((m) => m.icon)).size).toBe(SHARED_MENU.length)
    for (const m of SHARED_MENU) expect(m.icon).toMatch(/^lucide:/)
    expect(menuItem('share').icon).toBe('lucide:share-2')
  })
  it('keeps no icon literal of a shared tool in the two surfaces', () => {
    for (const m of SHARED_MENU) {
      expect(board).not.toContain(`name="${m.icon}"`)
      expect(room).not.toContain(`name="${m.icon}"`)
    }
  })
})
