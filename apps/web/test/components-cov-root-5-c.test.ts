// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BaseDialog, Icon, stubVue } from './components-cov-root-5-env'
import NameNudge from '../app/components/NameNudge.vue'
import NoteZoom from '../app/components/NoteZoom.vue'
import PairHost from '../app/components/PairHost.vue'
import RankingDialog from '../app/components/RankingDialog.vue'

enableAutoUnmount(afterEach)
const stubs = { Icon, BaseDialog }

beforeEach(() => {
  vi.unstubAllGlobals()
  stubVue()
})

describe('RankingDialog while the board is hidden', () => {
  it('has nothing to rank, chart or compare', () => {
    const ui = reactive({ dialog: 'ranking', close: vi.fn() })
    vi.stubGlobal('useUiStore', () => ui)
    vi.stubGlobal('useBoardStore', () => reactive({ snapshot: null, columns: [], roomId: null, access: {} }))
    vi.stubGlobal('useToasts', () => ({ push: vi.fn() }))
    vi.stubGlobal('useTeamStore', () => ({ ws: null }))
    const w = mount(RankingDialog, { global: { stubs } })
    expect(w.text()).toContain('ranking.hidden')
    const vm = w.vm as unknown as Record<string, unknown>
    expect(vm.ranking).toBeNull()
    expect(vm.top).toEqual([])
    expect(vm.stats).toBeNull()
    expect(vm.insights).toBeNull()
    expect(vm.trends).toBeNull()
  })
})

describe('NoteZoom on an idea that is not there', () => {
  function setup() {
    const ui = reactive({
      dialog: null as string | null,
      zoomNoteId: 'ghost' as string | null,
      zoomGroupId: 'g' as string | null,
      spotlightNoteId: null as string | null,
    })
    const board = reactive({ snapshot: { notes: [] as unknown[] }, columns: [], itemsFor: vi.fn(() => []) })
    vi.stubGlobal('useUiStore', () => ui)
    vi.stubGlobal('useBoardStore', () => board)
    vi.stubGlobal('useToasts', () => ({ push: vi.fn() }))
    return { ui, board }
  }

  it('announces nothing, has no card to trap focus in and falls back to empty heading and size', async () => {
    const { board } = setup()
    const w = mount(NoteZoom, { props: { mode: 'zoom' }, attachTo: document.body, global: { stubs } })
    await flushPromises()
    expect(w.find('.spot').exists()).toBe(false)
    expect(board.itemsFor).not.toHaveBeenCalled()
    const vm = w.vm as unknown as { size: string; heading: string; announce: string }
    expect(vm.heading).toBe('')
    expect(board.itemsFor).toHaveBeenCalledWith('', 'time')
    expect(vm.size).toBe('xl')
    expect(vm.announce).toBe('')
    const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true })
    document.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(true)
  })
})

describe('NameNudge when another popup holds the stage', () => {
  it('stays hidden while the slot is not granted', async () => {
    const claim = vi.fn(() => false)
    vi.stubGlobal('usePopupSlot', () => ({ claim, release: vi.fn(), heldByOther: () => false }))
    vi.stubGlobal('useBoardStore', () => ({ roomId: 'room-x', snapshot: { notes: [{ mine: true }] } }))
    vi.stubGlobal('useIdentityStore', () => ({ name: '', nudgeOff: false }))
    vi.stubGlobal('useUiStore', () => ({ presenter: false, dialog: null }))
    const w = mount(NameNudge, { global: { stubs } })
    await flushPromises()
    expect(claim).toHaveBeenCalledWith('name-nudge')
    expect(w.find('[data-testid="name-nudge"]').exists()).toBe(false)
  })
})

describe('PairHost before a code exists', () => {
  it('has no link', () => {
    vi.stubGlobal('useVaultStore', () => ({}))
    vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
    const w = mount(PairHost, { global: { stubs: { Icon, QrCode: true } } })
    expect((w.vm as unknown as { link: string }).link).toBe('')
  })
})
