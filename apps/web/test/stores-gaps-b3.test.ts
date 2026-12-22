import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  const disk = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  })
  vi.stubGlobal('useBoardStore', () => ({ snapshot: null, columns: [] }))
})

describe('live store', () => {
  it('leaves a peer that is in no column out of the column map', async () => {
    const { useLiveStore } = await import('../app/stores/live')
    const live = useLiveStore()
    live.setFocus({ conn: 'a', column: null, note: null, typing: false, editing: false } as never, null)
    expect(live.inColumn.size).toBe(0)
    expect(live.status('a').status).toBe('online')
  })
})

describe('ui store', () => {
  it('uses the sizes, write size and widths of the room, else the saved ones', async () => {
    const { useUiStore } = await import('../app/stores/ui')
    const { useSettingsStore } = await import('../app/stores/settings')
    const ui = useUiStore()
    localStorage.setItem('rb.colsize.old', JSON.stringify({ c1: 'wide' }))
    localStorage.setItem('rb.writesize.old', JSON.stringify('large'))
    ui.loadColumnSizes('old')
    expect([ui.columnSizes, ui.writeSize, ui.columnWidths]).toEqual([{ c1: 'wide' }, 'large', {}])
    useSettingsStore().s.linkColumns = false
    ui.setWriteSize('old', 'small')
    ui.setColumnWriteSize('old', 'c1', 'small')
    ui.setColumnSize('old', 'c1', 'narrow')
    expect([ui.columnSizes, ui.writeSize]).toEqual([{ c1: 'narrow' }, 'small'])
  })

  it('forgets the last group column when no group stays open', async () => {
    const { useUiStore } = await import('../app/stores/ui')
    const ui = useUiStore()
    ui.openGroup('c1', 'g1')
    ui.closeGroup('c1')
    expect(ui.lastGroupColumn).toBeNull()
    ui.openGroup('c1', 'g1')
    ui.reconcileGroups([])
    expect(ui.lastGroupColumn).toBeNull()
    expect(ui.openGroupIds).toEqual({})
    ui.openGroup('c1', 'g1')
    ui.openGroup('c2', 'g2')
    ui.reconcileGroups([{ id: 'g1', columnId: 'c1' }])
    expect(ui.lastGroupColumn).toBe('c1')
    ui.reconcileGroups([{ id: 'g1', columnId: 'c1' }]) // still open: nothing changes
    expect(ui.lastGroupColumn).toBe('c1')
  })

  it('has the normal writing size in a room with nothing saved', async () => {
    const { useUiStore } = await import('../app/stores/ui')
    const ui = useUiStore()
    ui.loadColumnSizes('fresh')
    expect([ui.columnSizes, ui.writeSize]).toEqual([{}, 'normal'])
  })
})
