import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = {
  snapshot: { groups: [{ columnId: 'c2' }] } as { groups: { columnId: string }[] } | null,
  columns: [{ id: 'c1' }, { id: 'c2' }],
}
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
  vi.stubGlobal('useBoardStore', () => board)
})

const make = async () => (await import('../app/stores/ui')).useUiStore()

describe('ui store', () => {
  it('opens and closes dialogs and their targets', async () => {
    const ui = await make()
    ui.open('share')
    expect(ui.dialog).toBe('share')
    ui.close()
    expect(ui.dialog).toBeNull()
    ui.openExport('jira')
    expect([ui.dialog, ui.exportDest]).toEqual(['export', 'jira'])
    ui.openActionFrom({ sourceId: 's', text: 't', owner: 'o' })
    expect([ui.dialog, ui.actionFrom?.sourceId]).toEqual(['actions', 's'])
    ui.openActionsFor('n1')
    expect(ui.focusSource).toBe('n1')
    ui.openPalette('n1')
    expect([ui.dialog, ui.paletteTarget]).toEqual(['palette', { kind: 'note', id: 'n1' }])
    ui.openPalette('g1', 'group')
    expect(ui.paletteTarget?.kind).toBe('group')
    ui.editColumn('c1')
    expect([ui.dialog, ui.editingColumnId]).toEqual(['column', 'c1'])
  })

  it('opens the composer and edits an idea in it', async () => {
    const ui = await make()
    ui.openCompose('c1')
    expect(ui.composeColumn).toBe('c1')
    ui.closeCompose()
    expect(ui.composeColumn).toBeNull()
    ui.editInComposer('n', 'c2')
    expect([ui.composerEdit, ui.composeColumn]).toEqual([{ noteId: 'n', columnId: 'c2' }, 'c2'])
    ui.stopComposerEdit()
    expect(ui.composerEdit).toBeNull()
  })

  it('expands one column, or every column with groups while columns are linked', async () => {
    const ui = await make()
    const settings = useSettingsStore()
    settings.s.linkColumns = false
    ui.toggleExpanded('c1')
    expect([...ui.expandedColumns]).toEqual(['c1'])
    ui.toggleExpanded('c1')
    expect(ui.expandedColumns.size).toBe(0)
    settings.s.linkColumns = true
    ui.toggleExpanded('c1')
    expect([...ui.expandedColumns].sort()).toEqual(['c1', 'c2'])
    board.snapshot = null
    ui.toggleExpanded('c1')
    expect([...ui.expandedColumns]).toEqual(['c2'])
    board.snapshot = { groups: [{ columnId: 'c2' }] }
  })

  it('keeps one open group per column and reconciles them with the board', async () => {
    const ui = await make()
    ui.openGroup('c1', 'g1', { rename: true })
    expect([ui.lastGroupColumn, ui.renameGroupId]).toEqual(['c1', 'g1'])
    ui.openGroup('c2', 'g2')
    expect([ui.lastGroupColumn, ui.renameGroupId]).toEqual(['c2', null])
    ui.closeGroup('c2')
    expect(ui.lastGroupColumn).toBe('c1')
    ui.closeGroup('c9')
    ui.reconcileGroups([])
    expect([ui.openGroupIds, ui.lastGroupColumn]).toEqual([{}, null])
  })

  it('leaves presentation with the default view and the laser off', async () => {
    const ui = await make()
    ui.expandedColumns = new Set(['c1'])
    ui.laser = true
    ui.presenter = true
    await nextTick()
    expect(ui.expandedColumns.size).toBe(0)
    expect(ui.laser).toBe(true)
    ui.presenter = false
    await nextTick()
    expect(ui.laser).toBe(false)
  })

  it('filters and focuses', async () => {
    const ui = await make()
    ui.filter = { ...ui.filter, text: 'x' }
    ui.resetFilter()
    expect(ui.filter.text).toBe('')
    ui.filterOpen = true
    expect(ui.filterOpen).toBe(true)
    expect(ui.focusStyle).toBe('centre')
    ui.focusStyle = 'accordion'
    expect(ui.focusStyle).toBe('accordion')
  })

  it('remembers column sizes and the writing area per board', async () => {
    const ui = await make()
    expect([
      ui.columnSizes,
      ui.writeSize,
      ui.columnWidths,
      ui.writeHeight,
      ui.writeSizeOf('c1'),
      ui.writeHeightOf('c1'),
    ]).toEqual([{}, 'normal', {}, null, 'normal', null])
    ui.setColumnWidth('r', 'c1', 200) // no room open yet: still stored for the room asked
    ui.loadColumnSizes('r')
    expect(ui.columnWidths).toEqual({ c1: 200 })
    ui.setWriteSize('r', 'large')
    expect(ui.writeSize).toBe('large')
    ui.setColumnWriteSize('r', 'c1', 'small')
    expect(ui.writeSizeOf('c1')).toBe('small')
    ui.setColumnWriteSize('r', 'c1', 'large') // the room's own size: no per-column override
    expect(ui.writeSizeOf('c1')).toBe('large')
    ui.setColumnWriteHeight('r', 'c1', 90)
    expect(ui.writeHeightOf('c1')).toBe(90)
    ui.setWriteHeight('r', 70)
    expect(ui.writeHeight).toBe(70)
    ui.setAllWriteSize('r', 'small')
    expect(ui.writeSize).toBe('small')
    // linked: a preset reaches every column and replaces a dragged width
    useSettingsStore().s.linkColumns = true
    ui.setColumnSize('r', 'c1', 'wide')
    expect(ui.columnSizes).toEqual({ c1: 'wide', c2: 'wide' })
    expect(ui.columnWidths.c1).toBeUndefined()
    useSettingsStore().s.linkColumns = false
    ui.setColumnSize('r', 'c2', 'narrow')
    expect(ui.columnSizes).toEqual({ c1: 'wide', c2: 'narrow' })
    // a null room changes nothing
    ui.setColumnSize(null, 'c1', 'full')
    ui.setColumnWidth(null, 'c1', 1)
    ui.setWriteSize(null, 'small')
    ui.setAllWriteSize(null, 'small')
    ui.setWriteHeight(null, 1)
    ui.setColumnWriteSize(null, 'c1', 'small')
    ui.setColumnWriteHeight(null, 'c1', 1)
    ui.loadColumnSizes(null)
    expect(ui.columnSizes).toEqual({})
  })
})
