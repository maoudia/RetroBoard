// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BaseDialog, Icon, stubVue } from './components-cov-root-5-env'
import AttentionDigest from '../app/components/AttentionDigest.vue'
import ColorPicker from '../app/components/ColorPicker.vue'
import DestroyDialog from '../app/components/DestroyDialog.vue'
import ExportAction from '../app/components/ExportAction.vue'
import GravatarField from '../app/components/GravatarField.vue'
import LocaleSwitch from '../app/components/LocaleSwitch.vue'

enableAutoUnmount(afterEach)
const stubs = { Icon, BaseDialog }

beforeEach(() => {
  vi.unstubAllGlobals()
  stubVue()
})

describe('DestroyDialog', () => {
  function setup(opts: { room?: boolean; title?: string | undefined; dialog?: string } = {}) {
    const ui = reactive({ dialog: opts.dialog ?? 'destroy', close: vi.fn(() => (ui.dialog = '')) })
    const destroyBoard = vi.fn()
    const board = { settings: opts.title === undefined ? undefined : { title: opts.title }, commands: { destroyBoard } }
    vi.stubGlobal('useUiStore', () => ui)
    vi.stubGlobal('useRoomBoard', () => board)
    vi.stubGlobal('roomTools', ref(opts.room ? {} : null))
    return { ui, destroyBoard }
  }

  it('asks for the board title and destroys on a match', async () => {
    const { ui, destroyBoard } = setup({ title: 'Sprint' })
    const w = mount(DestroyDialog, { global: { stubs } })
    const btn = w.get('[data-testid="destroy-confirm"]')
    expect(btn.attributes('disabled')).toBeDefined()
    await w.get('form').trigger('submit')
    expect(destroyBoard).not.toHaveBeenCalled()
    await w.get('[data-testid="destroy-title"]').setValue(' sprint ')
    expect(btn.attributes('disabled')).toBeUndefined()
    await w.get('form').trigger('submit')
    expect(destroyBoard).toHaveBeenCalledOnce()
    expect(ui.close).toHaveBeenCalled()
  })

  it('uses the phrase of a poker room and its own words', () => {
    setup({ room: true })
    const w = mount(DestroyDialog, { props: { phrase: ' Room ' }, global: { stubs } })
    expect(w.text()).toContain('Fermer cette salle')
    expect(w.text()).toContain('Room')
  })

  it('has an empty title without phrase or settings and never matches', async () => {
    setup({ room: true })
    const w = mount(DestroyDialog, { global: { stubs } })
    expect(w.get('[data-testid="destroy-confirm"]').attributes('disabled')).toBeDefined()
    setup({})
    const w2 = mount(DestroyDialog, { global: { stubs } })
    expect(w2.get('[data-testid="destroy-confirm"]').attributes('disabled')).toBeDefined()
  })

  it('closes from the dialog and cancel, resets the field on open', async () => {
    const { ui } = setup({ title: 'A' })
    const w = mount(DestroyDialog, { global: { stubs } })
    await w.get('[data-testid="destroy-title"]').setValue('A')
    await w.get('.x').trigger('click')
    expect(ui.close).toHaveBeenCalledTimes(1)
    ui.dialog = 'destroy'
    await flushPromises()
    expect((w.get('[data-testid="destroy-title"]').element as HTMLInputElement).value).toBe('')
    await w.get('.btn-ghost').trigger('click')
    expect(ui.close).toHaveBeenCalledTimes(2)
  })

  it('ignores a close request when another dialog is open', async () => {
    const { ui } = setup({ title: 'A' })
    const w = mount(DestroyDialog, {
      global: {
        stubs: {
          Icon,
          BaseDialog: { ...BaseDialog, template: '<button class="y" @click="$emit(\'update:open\', false)" />' },
        },
      },
    })
    ui.dialog = 'other'
    await flushPromises()
    await w.get('.y').trigger('click')
    expect(ui.close).not.toHaveBeenCalled()
    await w.get('.y').trigger('click')
    ui.dialog = 'destroy'
    await w.get('.y').trigger('click')
    expect(ui.close).toHaveBeenCalledOnce()
  })
})

describe('ExportAction', () => {
  function setup(extra: Record<string, unknown> = {}) {
    const actions = {
      copy: vi.fn(async () => {}),
      protect: vi.fn(async (f: unknown) => f),
      save: vi.fn(),
    }
    vi.stubGlobal('useExportAction', () => actions)
    const mk = (props: Record<string, unknown>) =>
      mount(ExportAction, {
        props: { label: 'Go', kind: 'copy', build: async () => null, ...extra, ...props } as never,
        global: { stubs },
      })
    return { actions, mk }
  }

  it('copies a clip and shows the copy icon', async () => {
    const { actions, mk } = setup()
    const w = mk({ build: () => ({ text: 'x' }), primary: true, small: true })
    expect(w.find('[data-icon="lucide:copy"]').exists()).toBe(true)
    expect(w.classes()).toEqual(expect.arrayContaining(['btn-primary', 'btn-sm']))
    await w.trigger('click')
    await flushPromises()
    expect(actions.copy).toHaveBeenCalledWith({ text: 'x' })
  })

  it('does nothing when there is nothing to build', async () => {
    const { actions, mk } = setup()
    const w = mk({})
    await w.trigger('click')
    await flushPromises()
    expect(actions.copy).not.toHaveBeenCalled()
    expect(actions.protect).not.toHaveBeenCalled()
    expect(w.attributes('aria-busy')).toBeUndefined()
  })

  it('stages a protected file, or saves it when direct', async () => {
    const { actions, mk } = setup()
    const file = { name: 'a.json' }
    const w = mk({ kind: 'json', build: () => file, passphrase: 'pw' })
    await w.trigger('click')
    await flushPromises()
    expect(actions.protect).toHaveBeenCalledWith(file, 'pw')
    expect(w.emitted('staged')?.[0]).toEqual([file])
    const d = mk({ kind: 'json', build: () => file, direct: true })
    await d.trigger('click')
    await flushPromises()
    expect(actions.save).toHaveBeenCalledWith(file)
  })

  it('stops when protect gives no file', async () => {
    const { actions, mk } = setup()
    actions.protect.mockResolvedValueOnce(null as never)
    const w = mk({ kind: 'json', build: () => ({ name: 'a' }), direct: true })
    await w.trigger('click')
    await flushPromises()
    expect(actions.save).not.toHaveBeenCalled()
    expect(w.emitted('staged')).toBeUndefined()
  })

  it('is busy while building and ignores a second click', async () => {
    const { mk } = setup()
    let release: (v: null) => void = () => {}
    const build = vi.fn(() => new Promise<null>((r) => (release = r)))
    const w = mk({ build })
    await w.trigger('click')
    expect(w.attributes('aria-busy')).toBe('true')
    w.element.removeAttribute('disabled')
    await w.trigger('click')
    expect(build).toHaveBeenCalledOnce()
    release(null)
    await flushPromises()
    expect(w.attributes('aria-busy')).toBeUndefined()
  })
})

describe('GravatarField', () => {
  function setup(gravatar = '', missing = false) {
    const settings = reactive({ s: { gravatar }, patch: vi.fn() })
    vi.stubGlobal('useSettingsStore', () => settings)
    vi.stubGlobal('useGravatar', () => ({ missing: ref(missing) }))
    return settings
  }

  it('rejects an invalid email', async () => {
    const settings = setup()
    const w = mount(GravatarField, { global: { stubs } })
    await w.get('[data-testid="gravatar-email"]').setValue('nope')
    await w.get('[data-testid="gravatar-on"]').trigger('click')
    await flushPromises()
    expect(w.find('[role="alert"]').exists()).toBe(true)
    expect(settings.patch).not.toHaveBeenCalled()
  })

  it('keeps only the hash of a valid email (Enter too)', async () => {
    const settings = setup()
    const w = mount(GravatarField, { global: { stubs } })
    const input = w.get('[data-testid="gravatar-email"]')
    await input.setValue('a@b.co')
    await input.trigger('keydown', { key: 'Enter' })
    await vi.waitFor(() => expect(settings.patch).toHaveBeenCalled())
    expect(settings.patch).toHaveBeenCalledWith({ gravatar: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(w.find('[role="alert"]').exists()).toBe(false)
  })

  it('shows the active or missing state and turns off', async () => {
    const settings = setup('h', false)
    const w = mount(GravatarField, { global: { stubs } })
    expect(w.get('[data-testid="gravatar-state"]').text()).toBe('profile.gravatar.active')
    await w.get('[data-testid="gravatar-off"]').trigger('click')
    expect(settings.patch).toHaveBeenCalledWith({ gravatar: '' })
    setup('h', true)
    const m = mount(GravatarField, { global: { stubs } })
    expect(m.get('[data-testid="gravatar-state"]').text()).toBe('profile.gravatar.missing')
  })
})

describe('LocaleSwitch', () => {
  it('marks the locale and patches the setting', async () => {
    const settings = { patch: vi.fn() }
    vi.stubGlobal('useSettingsStore', () => settings)
    const w = mount(LocaleSwitch, { props: { testPrefix: 'p-' }, global: { stubs } })
    const fr = w.get('[data-testid="p-lang-fr"]')
    expect(fr.attributes('aria-pressed')).toBe('true')
    await w.get('[data-testid="p-lang-en"]').trigger('click')
    expect(settings.patch).toHaveBeenCalledWith({ locale: 'en' })
    expect(fr.text()).toBe('FR')
    const named = mount(LocaleSwitch, { props: { named: true }, global: { stubs } })
    expect(named.get('[data-testid="lang-en"]').text()).toBe('English')
  })
})

describe('ColorPicker', () => {
  it('emits pick and more, marks current, menu roles', async () => {
    const w = mount(ColorPicker, {
      props: { current: 2, menu: true, swatchTestid: 'sw', moreTestid: 'more' },
      global: { stubs },
    })
    expect(w.get('[data-testid="sw-2"]').attributes('aria-checked')).toBe('true')
    expect(w.get('[data-testid="sw-2"]').attributes('role')).toBe('menuitemradio')
    await w.get('[data-testid="sw-3"]').trigger('click')
    expect(w.emitted('pick')?.[0]).toEqual([3])
    await w.get('[data-testid="more"]').trigger('click')
    expect(w.emitted('more')).toHaveLength(1)
    const plain = mount(ColorPicker, { props: { current: null }, global: { stubs } })
    expect(plain.find('.sw').attributes('role')).toBe('radio')
    expect(plain.find('.dd-item').attributes('role')).toBeUndefined()
  })
})

describe('AttentionDigest', () => {
  afterEach(() => vi.useRealTimers())
  function setup(initial: { category: string; count: number }[]) {
    const lines = ref(initial)
    const dismiss = vi.fn(() => (lines.value = []))
    vi.stubGlobal('useAttentionDigest', () => ({ lines, dismiss }))
    return { lines, dismiss }
  }

  it('dismisses by itself after 8 s, unless held', async () => {
    vi.useFakeTimers()
    const { dismiss } = setup([{ category: 'chat', count: 2 }])
    const w = mount(AttentionDigest, { global: { stubs } })
    expect(w.find('[data-testid="digest-chat"]').exists()).toBe(true)
    await w.trigger('pointerenter')
    vi.advanceTimersByTime(9000)
    expect(dismiss).not.toHaveBeenCalled()
    await w.trigger('pointerleave')
    vi.advanceTimersByTime(8000)
    expect(dismiss).toHaveBeenCalledOnce()
  })

  it('holds on focus, re-arms on blur, dismisses on click', async () => {
    vi.useFakeTimers()
    const { dismiss } = setup([{ category: 'chat', count: 1 }])
    const w = mount(AttentionDigest, { global: { stubs } })
    await w.trigger('focusin')
    await w.trigger('focusout')
    await w.get('[data-testid="digest-read"]').trigger('click')
    expect(dismiss).toHaveBeenCalledOnce()
  })

  it('arms on new lines and holds when they are gone', async () => {
    vi.useFakeTimers()
    const { lines, dismiss } = setup([])
    const w = mount(AttentionDigest, { global: { stubs } })
    lines.value = [{ category: 'chat', count: 1 }]
    await flushPromises()
    vi.advanceTimersByTime(8000)
    expect(dismiss).toHaveBeenCalledOnce()
    w.unmount()
  })
})
