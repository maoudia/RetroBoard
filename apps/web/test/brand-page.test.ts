// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { BRAND } from '@retroboard/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onMounted, ref } from 'vue'
import BrandPage from '../app/components/BrandPage.vue'

const head = vi.fn()
const stubs = { BrandSky: true, Icon: true, NuxtLink: { template: '<a><slot /></a>' } }

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('onMounted', onMounted)
  vi.stubGlobal('useHead', head)
  vi.stubGlobal('useExportAction', () => ({ copy: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())

describe('the brand kit page', () => {
  it.each(['fr', 'en'] as const)('offers the marks and the colours, and links to the other language (%s)', (lang) => {
    const w = mount(BrandPage, { props: { lang }, global: { stubs } })
    expect(w.findAll('[data-testid^=brand-mark-]')).toHaveLength(5)
    expect(w.findAll('[data-testid^=brand-copy-]')).toHaveLength(4)
    expect(w.get('[data-testid=brand-lang]').attributes('hreflang')).toBe(lang === 'fr' ? 'en' : 'fr')
    expect(w.text()).toContain(BRAND[lang]['brand.page.lead'])
    expect(head).toHaveBeenCalled()
  })

  it('copies a colour through the shared action and marks it, and marks nothing when the copy fails', async () => {
    const copy = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    vi.stubGlobal('useExportAction', () => ({ copy }))
    const w = mount(BrandPage, { props: { lang: 'en' }, global: { stubs } })
    await w.get('[data-testid=brand-copy-blue]').trigger('click')
    await flushPromises()
    expect(copy).toHaveBeenCalledWith({ text: '#2B7FFF', done: 'Copied #2B7FFF' })
    expect(w.get('[data-testid=brand-copy-blue] icon-stub').attributes('name')).toBe('lucide:check')
    await w.get('[data-testid=brand-copy-ink]').trigger('click')
    await flushPromises()
    expect(w.findAll('icon-stub[name="lucide:check"]').length).toBe(3) // the three "say" lines of the voice only
  })

  it('names the same strings in both languages', () => {
    expect(Object.keys(BRAND.fr)).toEqual(Object.keys(BRAND.en))
  })
})
