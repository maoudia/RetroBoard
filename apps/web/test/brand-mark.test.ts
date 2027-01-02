// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { useId } from 'vue'
import BrandMark from '../app/components/BrandMark.vue'

describe('BrandMark', () => {
  beforeAll(() => void vi.stubGlobal('useId', useId))
  it('draws three notes that read as an R, one of them orange (the person), its height set by the prop', () => {
    const w = mount(BrandMark, { props: { size: 40 } })
    expect(w.attributes('height')).toBe('40')
    expect(w.attributes('width')).toBe('38')
    const fills = w.findAll('g > *').map((x) => x.attributes('fill')!)
    expect(fills.map((f) => f.at(-2))).toEqual(['a', 'b', 'c'])
    // Every colour named is drawn by this mark itself.
    for (const f of fills) expect(w.find(`[id="${f.slice(5, -1)}"]`).exists()).toBe(true)
  })

  it('draws the app icon tile on request: white notes on the blue gradient, the person in orange', () => {
    const w = mount(BrandMark, { props: { tile: true } })
    expect(w.attributes('viewBox')).toBe('0 0 72 72')
    expect(w.attributes('width')).toBe('24')
    expect(w.findAll('rect')).toHaveLength(2)
    expect(w.findAll('g > *').map((x) => x.attributes('fill')!.slice(0, 4))).toEqual(['#fff', 'url(', '#fff'])
  })
})
