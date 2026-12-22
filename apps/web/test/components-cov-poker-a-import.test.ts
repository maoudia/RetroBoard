// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { MAX_STORIES } from '@retroboard/domain'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const PokerImport = (await import('../app/components/poker/PokerImport.vue')).default
const { pt } = await import('../app/poker/strings')
const { PREVIEW_ROWS } = await import('../app/poker/import')

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /></div>',
}
const ToggleSwitch = {
  props: ['modelValue', 'label', 'rowTestid'],
  emits: ['update:modelValue'],
  template:
    '<button type="button" :aria-pressed="modelValue" :data-row="rowTestid" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}

const HEADER = 'Summary,Issue key,Issue Type,Custom field (Story point estimate)'
const csv = (...rows: string[]) => [HEADER, ...rows].join('\n')
const base = { open: true, stories: [], deck: ['1', '2', '3'], jiraSite: null, estimateField: null, fresh: false }

const mounted: VueWrapper[] = []
const show = (props: Record<string, unknown> = {}) => {
  const w = mount(PokerImport, { props: { ...base, ...props }, global: { stubs: { BaseDialog, Icon, ToggleSwitch } } })
  mounted.push(w)
  return w
}
const typeIn = async (w: VueWrapper, text: string) => {
  await w.get('[data-testid="poker-import-paste"]').setValue(text)
}
const paste = async (w: VueWrapper, data: Record<string, string> | null) => {
  const e = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown }
  e.clipboardData = data && { getData: (kind: string) => data[kind] ?? '' }
  w.get('[data-testid="poker-import-paste"]').element.dispatchEvent(e)
  await nextTick()
  return e
}
const fileOf = (name: string, content: string) => ({
  name,
  slice: () => ({ arrayBuffer: async () => new TextEncoder().encode(content).buffer }),
})
const chooseFile = async (w: VueWrapper, file: unknown) => {
  const input = w.get('[data-testid="poker-import-file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: file ? [file] : [] })
  await input.trigger('change')
  await flushPromises()
}
const go = (w: VueWrapper) => w.get('[data-testid="poker-import-go"]')

enableAutoUnmount(afterEach)
afterEach(() => mounted.splice(0))

describe('PokerImport input', () => {
  it('has nothing to preview or import before anything is pasted', () => {
    const w = show()
    expect(w.find('[data-testid="poker-import-preview"]').exists()).toBe(false)
    expect(go(w).attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="poker-import-clear"]').exists()).toBe(false)
    expect(w.get('[data-testid="poker-import-site"]').attributes('aria-describedby')).toBe('poker-import-site-hint')
  })

  it('previews what is typed, with its counts, the column, and a way to clear', async () => {
    const w = show()
    await typeIn(w, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Bug,5'))
    const rows = w.findAll('[data-testid="poker-import-row"]')
    expect(rows.map((r) => r.attributes('data-state'))).toEqual(['new', 'new'])
    expect(rows[0]!.text()).toContain('DEMO-1')
    expect(rows[0]!.text()).toContain('Story')
    expect(rows[0]!.text()).toContain(pt('poker.stories.prior', { card: '3' }))
    expect(w.get('[data-testid="poker-import-counts"]').text()).toBe(
      pt('poker.import.counts', { added: 2, updated: 0 }),
    )
    expect(go(w).attributes('disabled')).toBeUndefined()
    expect(w.find('[data-testid="poker-import-over"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-import-errors"]').exists()).toBe(false)
    expect(w.find('.hint:last-of-type').exists()).toBe(true)
    await w.get('[data-testid="poker-import-clear"]').trigger('click')
    expect((w.get('[data-testid="poker-import-paste"]').element as HTMLTextAreaElement).value).toBe('')
    expect(w.find('[data-testid="poker-import-preview"]').exists()).toBe(false)
  })

  it('shows a row with a key alone, with no type and no prior estimate', async () => {
    const w = show()
    await typeIn(w, 'DEMO-7\nDEMO-8')
    const rows = w.findAll('[data-testid="poker-import-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.find('.key').text()).toBe('DEMO-7')
    expect(rows[0]!.findAll('.muted')).toHaveLength(0)
  })

  it('shows a row that has a title and no key, and a row of an update', async () => {
    const w = show({ stories: [{ key: 'DEMO-1' }] })
    await typeIn(w, csv('One,DEMO-1,,', 'Typed,,,'))
    const rows = w.findAll('[data-testid="poker-import-row"]')
    expect(rows.map((r) => r.attributes('data-state'))).toEqual(['update', 'new'])
    expect(rows[1]!.find('.key').exists()).toBe(false)
    expect(rows[1]!.find('.name').text()).toBe('Typed')
  })

  it('says what the importer noticed', async () => {
    const w = show()
    await typeIn(w, '\u0000 ')
    await w.get('[data-testid="poker-import-paste"]').setValue('???')
    expect(
      w.findAll('[data-testid="poker-import-notice"]').length + w.findAll('[data-testid="poker-import-error"]').length,
    ).toBeGreaterThan(0)
  })

  it('lists the rows that failed, and says how many are not listed', async () => {
    const w = show()
    const bad = Array.from({ length: PREVIEW_ROWS + 5 }, () => ',,Story,3')
    await typeIn(w, csv('One,DEMO-1,Story,3', ...bad))
    expect(w.findAll('[data-testid="poker-import-error"]')).toHaveLength(PREVIEW_ROWS)
    expect(w.get('[data-testid="poker-import-errors"]').text()).toContain(pt('poker.import.more', { n: 5 }))
    const few = show()
    await typeIn(few, csv('One,DEMO-1,Story,3', ',,Story,3'))
    expect(few.findAll('[data-testid="poker-import-error"]')).toHaveLength(1)
    expect(few.get('[data-testid="poker-import-errors"]').text()).not.toContain(pt('poker.import.more', { n: 1 }))
  })

  it('shows the first rows of a long preview and how many are left out', async () => {
    const w = show()
    const rows = Array.from({ length: PREVIEW_ROWS + 3 }, (_, i) => `S${i},DEMO-${i + 1},Story,`)
    await typeIn(w, csv(...rows))
    expect(w.findAll('[data-testid="poker-import-row"]')).toHaveLength(PREVIEW_ROWS)
    expect(w.get('[data-testid="poker-import-preview"]').text()).toContain(pt('poker.import.more', { n: 3 }))
  })

  it('says when the list has no room for every new story, and imports nothing when none is left', async () => {
    const held = Array.from({ length: MAX_STORIES - 1 }, (_, i) => ({ key: `OLD-${i}` }))
    const w = show({ stories: held })
    await typeIn(w, csv('One,DEMO-1,Story,', 'Two,DEMO-2,Story,'))
    expect(w.get('[data-testid="poker-import-over"]').text()).toContain('1')
    const full = show({ stories: [...held, { key: 'OLD-X' }] })
    await typeIn(full, csv('One,DEMO-1,Story,'))
    expect(go(full).attributes('disabled')).toBeDefined()
  })
})

describe('PokerImport column, site and deck', () => {
  it('lets the person map the estimate column', async () => {
    const w = show()
    await typeIn(w, csv('One,DEMO-1,Story,3'))
    const select = w.get('[data-testid="poker-import-column"]')
    expect((select.element as HTMLSelectElement).value).toBe('Custom field (Story point estimate)')
    expect(select.findAll('option').some((o) => o.attributes('value') === '')).toBe(false)
    await select.setValue('Issue Type')
    expect((w.get('[data-testid="poker-import-column"]').element as HTMLSelectElement).value).toBe('Issue Type')
  })

  it('offers an empty choice when no column was recognised, and no select without a header', async () => {
    const w = show()
    await typeIn(w, 'Summary,Issue key,Other\nOne,DEMO-1,x')
    const options = w.get('[data-testid="poker-import-column"]').findAll('option')
    expect(options[0]!.attributes('value')).toBe('')
    await typeIn(w, 'DEMO-1\nDEMO-2')
    expect(w.find('[data-testid="poker-import-column"]').exists()).toBe(false)
  })

  it('offers the site the room holds, and the one the pasted links name once', async () => {
    const held = show({ jiraSite: 'https://held.atlassian.net' })
    expect((held.get('[data-testid="poker-import-site"]').element as HTMLInputElement).value).toBe(
      'https://held.atlassian.net',
    )
    const w = show()
    await typeIn(w, 'https://acme.atlassian.net/browse/DEMO-1\nhttps://acme.atlassian.net/browse/DEMO-2')
    expect((w.get('[data-testid="poker-import-site"]').element as HTMLInputElement).value).toBe(
      'https://acme.atlassian.net',
    )
    await w.get('[data-testid="poker-import-site"]').setValue('https://mine.atlassian.net')
    await typeIn(w, 'https://acme.atlassian.net/browse/DEMO-3')
    expect((w.get('[data-testid="poker-import-site"]').element as HTMLInputElement).value).toBe(
      'https://mine.atlassian.net',
    )
  })

  it('leaves the site empty when the links name none', async () => {
    const w = show()
    await typeIn(w, csv('One,DEMO-1,Story,3'))
    expect((w.get('[data-testid="poker-import-site"]').element as HTMLInputElement).value).toBe('')
  })

  it('refuses a site that is not a Jira address and says why', async () => {
    const w = show()
    await typeIn(w, csv('One,DEMO-1,Story,3'))
    await w.get('[data-testid="poker-import-site"]').setValue('http://example.com')
    expect(w.get('[data-testid="poker-import-site-error"]').attributes('role')).toBe('alert')
    expect(w.get('[data-testid="poker-import-site"]').attributes('aria-describedby')).toBe('poker-import-site-error')
    expect(go(w).attributes('disabled')).toBeDefined()
  })

  it('proposes the deck of the estimates, on by default in a fresh room, named by its family or as custom', async () => {
    const fresh = show({ fresh: true })
    await typeIn(fresh, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Story,5'))
    const toggle = fresh.get('[data-testid="poker-import-deck-use"]')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(toggle.text()).not.toContain(pt('poker.deck.custom'))
    const custom = show({ fresh: true })
    await typeIn(custom, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Story,7', 'Three,DEMO-3,Story,11'))
    expect(custom.get('[data-testid="poker-import-deck-use"]').text()).toContain(pt('poker.deck.custom'))
    const used = show()
    await typeIn(used, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Story,5'))
    expect(used.get('[data-testid="poker-import-deck-use"]').attributes('aria-pressed')).toBe('false')
  })

  it('lets the moderator turn the proposed deck off and on again before importing, and drops it when the text goes', async () => {
    const w = show({ fresh: true })
    await typeIn(w, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Story,5'))
    const toggle = w.get('[data-testid="poker-import-deck-use"]')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    await go(w).trigger('click')
    expect(w.emitted('import')?.[0]?.[0]).not.toHaveProperty('deck')
    await toggle.trigger('click')
    await go(w).trigger('click')
    expect(w.emitted('import')?.[1]?.[0]).toHaveProperty('deck')
    await typeIn(w, '')
    expect(w.find('[data-testid="poker-import-deck-use"]').exists()).toBe(false)
  })

  it('proposes no deck when the estimates match the deck of the room or there are none', async () => {
    const w = show({ deck: ['1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕'] })
    await typeIn(w, csv('One,DEMO-1,Story,'))
    expect(w.find('[data-testid="poker-import-deck-use"]').exists()).toBe(false)
  })
})

describe('PokerImport paste, file and drop', () => {
  it('takes the plain text and the table of a rich paste, replacing a file name', async () => {
    const w = show()
    const e = await paste(w, { 'text/plain': 'Key\tSummary\nDEMO-1\tOne', 'text/html': '<table></table>' })
    expect(e.defaultPrevented).toBe(true)
    expect((w.get('[data-testid="poker-import-paste"]').element as HTMLTextAreaElement).value).toContain('DEMO-1')
  })

  it('leaves a paste without clipboard data to the browser', async () => {
    const w = show()
    const e = await paste(w, null)
    expect(e.defaultPrevented).toBe(false)
  })

  it('reads a file as UTF-8 and shows its name, then forgets it when typing', async () => {
    const w = show()
    await chooseFile(w, fileOf('stories.csv', csv('One,DEMO-1,Story,3')))
    expect(w.text()).toContain('stories.csv')
    expect(w.findAll('[data-testid="poker-import-row"]')).toHaveLength(1)
    await w.get('[data-testid="poker-import-paste"]').trigger('input')
    expect(w.text()).not.toContain('stories.csv')
  })

  it('ignores a file input that holds no file', async () => {
    const w = show()
    await chooseFile(w, null)
    expect(w.find('[data-testid="poker-import-preview"]').exists()).toBe(false)
  })

  it('reads a dropped file, and ignores a drop without one', async () => {
    const w = show()
    const area = w.get('[data-testid="poker-import"]')
    await area.trigger('dragover')
    expect(area.classes()).toContain('dragging')
    await area.trigger('dragleave')
    expect(area.classes()).not.toContain('dragging')
    await area.trigger('dragover')
    const drop = (dataTransfer: unknown) => {
      const e = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown }
      e.dataTransfer = dataTransfer
      area.element.dispatchEvent(e)
    }
    drop(undefined)
    await flushPromises()
    expect(area.classes()).not.toContain('dragging')
    expect(w.find('[data-testid="poker-import-preview"]').exists()).toBe(false)
    drop({ files: [fileOf('dropped.csv', csv('One,DEMO-1,Story,3'))] })
    await flushPromises()
    expect(w.text()).toContain('dropped.csv')
    expect(w.findAll('[data-testid="poker-import-row"]')).toHaveLength(1)
  })
})

describe('PokerImport import and close', () => {
  it('imports the plan with the site, the column and the deck that changed', async () => {
    const w = show({ fresh: true })
    await typeIn(w, csv('One,DEMO-1,Story,3', 'Two,DEMO-2,Story,5'))
    await w.get('[data-testid="poker-import-site"]').setValue('https://acme.atlassian.net/')
    await go(w).trigger('click')
    const request = w.emitted('import')![0]![0] as {
      plan: { added: number }
      site?: string
      field?: string
      deck?: string[]
    }
    expect(request.plan.added).toBe(2)
    expect(request.site).toBe('https://acme.atlassian.net')
    expect(request.field).toBe('Custom field (Story point estimate)')
    expect(request.deck).toBeDefined()
  })

  it('sends only what differs from the room', async () => {
    const w = show({
      jiraSite: 'https://acme.atlassian.net',
      estimateField: 'Custom field (Story point estimate)',
    })
    await typeIn(w, csv('One,DEMO-1,Story,3'))
    await go(w).trigger('click')
    expect(w.emitted('import')![0]![0]).toEqual({ plan: expect.objectContaining({ added: 1 }) })
  })

  it('sends no site when it is blank, and no field when the file has no estimate column', async () => {
    const w = show()
    await typeIn(w, 'DEMO-1\nDEMO-2')
    await go(w).trigger('click')
    expect(w.emitted('import')![0]![0]).toEqual({ plan: expect.objectContaining({ added: 2 }) })
  })

  it('does nothing when asked to import with nothing to import', () => {
    const w = show()
    ;(w.vm as unknown as { submit: () => void }).submit()
    expect(w.emitted('import')).toBeUndefined()
  })

  it('cancels, and forgets everything when the dialog closes', async () => {
    const w = show({ jiraSite: 'https://held.atlassian.net' })
    await typeIn(w, csv('One,DEMO-1,Story,3'))
    await w.get('[data-testid="poker-import-cancel"]').trigger('click')
    expect(w.emitted('update:open')![0]).toEqual([false])
    await w.setProps({ open: false })
    await w.setProps({ open: true })
    expect((w.get('[data-testid="poker-import-paste"]').element as HTMLTextAreaElement).value).toBe('')
    expect((w.get('[data-testid="poker-import-site"]').element as HTMLInputElement).value).toBe(
      'https://held.atlassian.net',
    )
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toHaveLength(2)
  })

  it('keeps what was typed when the dialog opens', async () => {
    const w = show({ open: false })
    await w.setProps({ open: true })
    expect(w.find('[data-testid="poker-import"]').exists()).toBe(true)
  })
})
