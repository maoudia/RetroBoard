// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIMITS } from '@retroboard/domain'
import TicketImport from '../app/components/estimation/TicketImport.vue'
import { takeEstimates } from '../app/estimation/ticket-estimates'
import { BaseDialog, Icon, t, vueGlobals } from './components-cov-est-export-env'

const board = reactive<Record<string, unknown>>({})
const ui = reactive<Record<string, unknown>>({})
const commands = {
  addColumn: vi.fn(),
  publish: vi.fn(),
  editNote: vi.fn(),
}
const mountImport = () => mount(TicketImport, { global: { stubs: { Icon, BaseDialog } } })
const area = (w: ReturnType<typeof mountImport>) => w.find('[data-testid=tickets-paste]')
const typed = async (w: ReturnType<typeof mountImport>, value: string) => {
  await area(w).setValue(value)
}
const vm = (w: ReturnType<typeof mountImport>) => w.vm as unknown as { run: () => Promise<void> }

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  sessionStorage.clear()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useUiStore', () => ui)
  for (const o of [board, ui]) for (const k of Object.keys(o)) Reflect.deleteProperty(o, k)
  ui.dialog = 'tickets'
  ui.close = vi.fn()
  Object.assign(board, {
    roomId: 'r1',
    settings: { noteMaxLength: 200 },
    snapshot: { notes: [{ id: 'old', text: 'PAY-1 Old title' }] },
    noteCount: 1,
    access: { canSteer: true },
    columns: [{ id: 'col', title: 'Tickets' }],
    commands,
  })
  commands.publish.mockReturnValue({ ok: true })
  commands.addColumn.mockReturnValue({ ok: true })
})

it('shows only the paste and the file at first, with nothing to import', () => {
  const w = mountImport()
  expect(w.find('[data-testid=tickets-preview]').exists()).toBe(false)
  expect(w.find('[data-testid=tickets-clear]').exists()).toBe(false)
  expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeDefined()
  expect(w.text()).toContain('tickets.file.drop')
})

it('a typed list of lines is previewed as new and updated tickets, with the lines notice', async () => {
  const w = mountImport()
  await typed(w, 'PAY-1 New title\nFix the build')
  expect(w.find('[data-testid=tickets-lines]').exists()).toBe(true)
  const rows = w.findAll('[data-testid=tickets-row]')
  expect(rows.map((r) => r.attributes('data-state'))).toEqual(['new', 'update'])
  expect(w.find('[data-testid=tickets-counts]').text()).toBe('tickets.counts{"added":1,"updated":1,"same":0}')
  expect(w.find('[data-testid=tickets-over]').exists()).toBe(false)
  expect(w.find('[data-testid=tickets-cut]').exists()).toBe(false)
  expect(w.find('[data-testid=tickets-errors]').exists()).toBe(false)
  expect(w.find('[data-testid=tickets-clear]').exists()).toBe(true)
  expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeUndefined()
})

it('a plain list of keys is read as keys, not as lines; a link keeps the key parser', async () => {
  const w = mountImport()
  await typed(w, 'PAY-5\nPAY-6')
  expect(w.find('[data-testid=tickets-lines]').exists()).toBe(false)
  expect(w.findAll('[data-testid=tickets-row]')).toHaveLength(2)
  await typed(w, 'https://jira.example.com/browse/PAY-7 Pay by card')
  expect(w.find('[data-testid=tickets-lines]').exists()).toBe(false)
  expect(w.findAll('[data-testid=tickets-row]')).toHaveLength(1)
})

it('a header with no row gets the empty notice and no preview; any other text is a list of lines', async () => {
  const w = mountImport()
  await typed(w, '   \n  ')
  expect(w.find('[data-testid=tickets-notice]').exists()).toBe(false)
  await typed(w, 'Issue key,Summary')
  expect(w.find('[data-testid=tickets-notice]').text()).toBe('tickets.notice.empty')
  expect(w.find('[data-testid=tickets-preview]').exists()).toBe(false)
  await typed(w, '!!!')
  expect(w.find('[data-testid=tickets-lines]').exists()).toBe(true)
  expect(w.findAll('[data-testid=tickets-row]')).toHaveLength(1)
})

it('an unchanged ticket is counted as the same, and an over-the-limit one as over', async () => {
  const w = mountImport()
  await typed(w, 'PAY-1 Old title')
  expect(w.find('[data-testid=tickets-counts]').text()).toBe('tickets.counts{"added":0,"updated":0,"same":1}')
  expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeDefined()
  board.noteCount = LIMITS.maxNotes - 1
  await typed(w, 'PAY-8 One\nPAY-9 Two')
  expect(w.find('[data-testid=tickets-over]').text()).toContain('"over":1')
})

it('a title cut to the note length is said', async () => {
  board.settings = { noteMaxLength: 12 }
  const w = mountImport()
  await typed(w, 'PAY-8 A title much longer than twelve characters\nPAY-9 Short')
  expect(w.find('[data-testid=tickets-cut]').exists()).toBe(true)
})

it('a board without settings or snapshot uses the default length and no notes', async () => {
  board.settings = null
  board.snapshot = null
  const w = mountImport()
  await typed(w, 'PAY-1 Old title')
  expect(w.find('[data-testid=tickets-counts]').text()).toContain('"added":1')
})

it('shows the rows that fail in a CSV, capped, and a notice for an unreadable input', async () => {
  const w = mountImport()
  const bad = Array.from({ length: 60 }, () => ',').join('\n')
  await typed(w, `Issue key,Summary\nPAY-2,Fine\n${bad}`)
  expect(w.findAll('[data-testid=tickets-error]')).toHaveLength(50)
  expect(w.find('[data-testid=tickets-error]').text()).toContain('tickets.reason.no-key-or-title')
  expect(w.find('[data-testid=tickets-preview]').exists()).toBe(true)
  await typed(w, 'Issue key,Summary\n"PAY-3,Open quote')
  expect(w.find('[data-testid=tickets-notice]').text()).toBe('tickets.notice.unreadable')
})

it('shows only the first rows of a long preview and how many more', async () => {
  const w = mountImport()
  await typed(w, Array.from({ length: 55 }, (_, i) => `NEW-${i + 1} Ticket ${i + 1}`).join('\n'))
  expect(w.findAll('[data-testid=tickets-row]')).toHaveLength(50)
  expect(w.text()).toContain('tickets.more{"n":5}')
})

it('a paste takes the plain text and the rich table; a paste without data is left alone', async () => {
  const w = mountImport()
  const fire = (data: unknown) => {
    const e = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'clipboardData', { value: data })
    area(w).element.dispatchEvent(e)
    return e
  }
  expect(fire(null).defaultPrevented).toBe(false)
  const e = fire({
    getData: (k: string) =>
      k === 'text/html'
        ? '<table><tr><th>Issue key</th><th>Summary</th></tr><tr><td>PAY-3</td><td>From html</td></tr></table>'
        : 'PAY-3\tFrom text',
  })
  await flushPromises()
  expect(e.defaultPrevented).toBe(true)
  expect((area(w).element as HTMLTextAreaElement).value).toBe('PAY-3\tFrom text')
  expect(w.find('[data-testid=tickets-row]').text()).toContain('PAY-3')
  await typed(w, 'PAY-4 Typed')
  expect(w.find('[data-testid=tickets-row]').text()).toContain('PAY-4')
})

it('reads a chosen file as text and shows its name; no file changes nothing', async () => {
  const w = mountImport()
  const input = w.find('[data-testid=tickets-file]')
  const pick = async (files: File[]) => {
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  await pick([])
  expect((area(w).element as HTMLTextAreaElement).value).toBe('')
  await pick([new File(['PAY-9 From a file\n'], 'jira.txt')])
  expect((area(w).element as HTMLTextAreaElement).value).toContain('PAY-9 From a file')
  expect(w.text()).toContain('jira.txt')
})

it('a dropped file is read; dragging over shows the drop state; a drop without a file does nothing', async () => {
  const w = mountImport()
  const zone = w.find('.import')
  await zone.trigger('dragover')
  expect(zone.classes()).toContain('dragging')
  await zone.trigger('dragleave')
  expect(zone.classes()).not.toContain('dragging')
  await zone.trigger('dragover')
  const drop = async (dataTransfer: unknown) => {
    const e = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'dataTransfer', { value: dataTransfer })
    zone.element.dispatchEvent(e)
    await flushPromises()
  }
  await drop(null)
  expect(zone.classes()).not.toContain('dragging')
  expect((area(w).element as HTMLTextAreaElement).value).toBe('')
  await drop({ files: [new File(['PAY-9 Dropped'], 'd.txt')] })
  expect((area(w).element as HTMLTextAreaElement).value).toContain('PAY-9 Dropped')
})

it('clear and close reset the dialog; closing it from outside resets it too', async () => {
  const w = mountImport()
  await typed(w, 'PAY-4 Typed')
  await w.find('[data-testid=tickets-clear]').trigger('click')
  expect((area(w).element as HTMLTextAreaElement).value).toBe('')
  await typed(w, 'PAY-4 Typed')
  await w.find('[data-testid=tickets-cancel]').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  ui.dialog = null
  await flushPromises()
  ui.dialog = 'tickets'
  await flushPromises()
  expect((area(w).element as HTMLTextAreaElement).value).toBe('')
})

it('the dialog only closes the tickets dialog, and only when asked to close', async () => {
  const w = mountImport()
  const dlg = w.findComponent(BaseDialog)
  dlg.vm.$emit('update:open', true)
  expect(ui.close).not.toHaveBeenCalled()
  dlg.vm.$emit('update:open', false)
  expect(ui.close).toHaveBeenCalledTimes(1)
  ui.dialog = 'other'
  await flushPromises()
  expect(w.find('.dlg').exists()).toBe(false)
  expect(ui.close).toHaveBeenCalledTimes(1)
})

it('imports: publishes the new tickets in the Tickets column, edits the known ones, keeps the estimates', async () => {
  const w = mountImport()
  await typed(w, 'Issue key,Summary,Story Points\nPAY-1,Changed,5\nPAY-2,Brand new,8')
  await w.find('[data-testid=tickets-go]').trigger('click')
  await flushPromises()
  expect(commands.addColumn).not.toHaveBeenCalled()
  expect(commands.publish).toHaveBeenCalledWith([{ columnId: 'col', text: expect.stringContaining('PAY-2') }])
  expect(commands.editNote).toHaveBeenCalledWith('old', expect.stringContaining('Changed'))
  expect(w.find('[data-testid=tickets-done]').text()).toBe('tickets.done{"added":1,"updated":1}')
  expect(takeEstimates('r1')).toEqual({ 'PAY-1': '5', 'PAY-2': '8' })
  expect((area(w).element as HTMLTextAreaElement).value).toBe('')
  expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeDefined()
})

it('imports edits only without making a column, and without a room keeps no estimates', async () => {
  board.roomId = null
  board.columns = []
  const w = mountImport()
  await typed(w, 'PAY-1 Changed')
  await w.find('[data-testid=tickets-go]').trigger('click')
  await flushPromises()
  expect(commands.addColumn).not.toHaveBeenCalled()
  expect(commands.publish).not.toHaveBeenCalled()
  expect(commands.editNote).toHaveBeenCalledWith('old', 'PAY-1 Changed')
  expect(w.find('[data-testid=tickets-done]').exists()).toBe(true)
})

it('makes the Tickets column when the board has none, and waits for it to show', async () => {
  vi.useFakeTimers()
  try {
    board.columns = []
    commands.addColumn.mockImplementation(() => {
      setTimeout(() => (board.columns = [{ id: 'new', title: 'Tickets' }]), 250)
      return { ok: true }
    })
    const w = mountImport()
    await typed(w, 'PAY-5 Five')
    const done = vm(w).run()
    await vi.advanceTimersByTimeAsync(1000)
    await done
    expect(commands.addColumn).toHaveBeenCalledWith({ title: 'Tickets', subtitle: '', icon: 'target' })
    expect(commands.publish).toHaveBeenCalledWith([{ columnId: 'new', text: 'PAY-5 Five' }])
  } finally {
    vi.useRealTimers()
  }
})

it('gives up when the new column never shows', async () => {
  vi.useFakeTimers()
  try {
    board.columns = []
    const w = mountImport()
    await typed(w, 'PAY-5 Five')
    const done = vm(w).run()
    await vi.advanceTimersByTimeAsync(6000)
    await done
    expect(commands.publish).not.toHaveBeenCalled()
    expect(w.find('[data-testid=tickets-done]').exists()).toBe(false)
    expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeUndefined()
  } finally {
    vi.useRealTimers()
  }
})

it('says the board is full of columns, or that the column could not be made', async () => {
  board.columns = []
  const w = mountImport()
  await typed(w, 'PAY-5 Five')
  commands.addColumn.mockReturnValue({ ok: false, error: 'limit-reached' })
  await w.find('[data-testid=tickets-go]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid=tickets-failure]').text()).toBe(`tickets.column.full{"max":${LIMITS.maxColumns}}`)
  commands.addColumn.mockReturnValue({ ok: false, error: 'other' })
  await w.find('[data-testid=tickets-go]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid=tickets-failure]').text()).toBe('tickets.failed')
})

it('says it failed when the notes are refused', async () => {
  commands.publish.mockReturnValue({ ok: false })
  const w = mountImport()
  await typed(w, 'PAY-5 Five')
  await w.find('[data-testid=tickets-go]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid=tickets-failure]').text()).toBe('tickets.failed')
  expect(commands.editNote).not.toHaveBeenCalled()
})

it('a guest cannot import, even when the run is called', async () => {
  board.access = { canSteer: false }
  const w = mountImport()
  await typed(w, 'PAY-5 Five')
  expect(w.find('[data-testid=tickets-go]').attributes('disabled')).toBeDefined()
  await vm(w).run()
  expect(commands.publish).not.toHaveBeenCalled()
  const empty = mountImport()
  await vm(empty).run()
  expect(commands.publish).not.toHaveBeenCalled()
})
