// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BrandMark from '../app/components/BrandMark.vue'

describe('BrandMark', () => {
  it('draws three notes that read as an R, one of them orange (the person), its height set by the prop', () => {
    const w = mount(BrandMark, { props: { size: 40 } })
    expect(w.attributes('height')).toBe('40')
    expect(w.attributes('width')).toBe('38')
    expect(w.findAll('g > *').map((x) => x.attributes('fill'))).toEqual(['#2b7fff', '#ff6900', '#2b7fff'])
  })

  it('draws the app icon tile on request: the mark on Ink', () => {
    const w = mount(BrandMark, { props: { tile: true } })
    expect(w.attributes('viewBox')).toBe('0 0 72 72')
    expect(w.attributes('width')).toBe('24')
    expect(w.findAll('rect')).toHaveLength(2)
  })
})
