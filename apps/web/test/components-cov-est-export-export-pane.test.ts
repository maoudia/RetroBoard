// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ExportPane from '../app/components/estimation/ExportPane.vue'
import { built, ExportAction, t, ToggleSwitch, vueGlobals } from './components-cov-est-export-env'

const estimation = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const stubs = { ExportAction, ToggleSwitch }
const mountPane = () => mount(ExportPane, { props: { passphrase: 'pw' }, global: { stubs } })

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  built.length = 0
  localStorage.clear()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useBoardStore', () => board)
  for (const k of Object.keys(estimation)) Reflect.deleteProperty(estimation, k)
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  board.settings = { title: 'Team Board' }
  board.snapshot = {
    columns: [{ id: 'c1' }],
    notes: [
      { id: 'a', columnId: 'c1', text: 'PAY-1 Pay by card', createdAt: 1 },
      { id: 'b', columnId: 'c1', text: 'Plain ticket', createdAt: 2 },
      { id: 'c', columnId: 'c1', text: 'PAY-3 Later', createdAt: 3 },
      { id: 'd', columnId: 'c1', text: 'PAY-4 Big', createdAt: 4 },
    ],
  }
  estimation.state = {
    estimates: { a: { card: '5' }, b: { card: '8' }, d: { card: 'XL' } },
    flags: { c: 'parked' },
    queue: [],
  }
})

it('says there is nothing to export without a board or a phase, or without any estimate', () => {
  board.snapshot = null
  expect(mountPane().find('[data-testid=estimates-none]').exists()).toBe(true)
  board.snapshot = { columns: [], notes: [] }
  estimation.state = null
  expect(mountPane().find('[data-testid=estimates-none]').exists()).toBe(true)
  estimation.state = { estimates: {}, flags: {}, queue: [] }
  expect(mountPane().find('[data-testid=estimates-counts]').exists()).toBe(false)
})

it('counts the estimates and warns about tickets without key and cards a number field refuses', () => {
  const w = mountPane()
  expect(w.find('[data-testid=estimates-counts]').text()).toBe('estimate.export.counts{"n":3}')
  expect(w.find('[data-testid=estimates-nokey]').text()).toBe('estimate.export.nokey{"n":1}')
  expect(w.find('[data-testid=estimates-nonnumeric]').text()).toContain('"cards":"XL"')
  expect(w.find('[data-testid=estimates-preview]').text()).toContain('PAY-1')
  estimation.state = { estimates: { a: { card: '5' } }, flags: {}, queue: [] }
  const clean = mountPane()
  expect(clean.find('[data-testid=estimates-nokey]').exists()).toBe(false)
  expect(clean.find('[data-testid=estimates-nonnumeric]').exists()).toBe(false)
})

it('builds the CSV with the field name asked, remembered trimmed; a blank name falls back', async () => {
  const w = mountPane()
  const input = w.find('[data-testid=estimates-field]')
  expect((input.element as HTMLInputElement).value).toBe('Story Points')
  await input.setValue('  Points  ')
  expect(JSON.parse(localStorage.getItem('retroboard:estimate-field')!)).toBe('Points')
  expect(w.find('[data-testid=estimates-preview]').text()).toContain('Points')
  await w.find('[data-testid=export-estimates-csv]').trigger('click')
  expect(built[0]).toMatchObject({ mime: 'text/csv', content: expect.stringContaining('PAY-1') })
  expect((built[0] as { name: string }).name).toMatch(/^team-board-estimates-.*\.csv$/)
  expect(w.emitted('staged')).toHaveLength(1)
  await input.setValue('   ')
  expect(w.find('[data-testid=estimates-preview]').text()).toContain('Story Points')
})

it('builds the Markdown, with or without the tickets that have no estimate, and the pasteable table', async () => {
  const w = mountPane()
  await w.find('[data-testid=export-estimates-md]').trigger('click')
  const only = built[0] as { content: string; mime: string; name: string }
  expect(only.mime).toBe('text/markdown')
  expect(only.name).toMatch(/\.md$/)
  expect(only.content).not.toContain('PAY-3')
  await w.find('[data-testid=estimates-only]').trigger('click')
  await w.find('[data-testid=export-estimates-md]').trigger('click')
  const all = built[1] as { content: string }
  expect(all.content).toContain('PAY-3')
  expect(all.content).toContain('estimate.state.parked')
  await w.find('[data-testid=export-estimates-copy]').trigger('click')
  expect(built[2]).toEqual({ html: expect.stringContaining('PAY-1'), text: expect.stringContaining('PAY-1') })
})

it('a board without a title still names its files', async () => {
  board.settings = null
  const w = mountPane()
  await w.find('[data-testid=export-estimates-csv]').trigger('click')
  expect((built[0] as { name: string }).name).toMatch(/-estimates-.*\.csv$/)
})
