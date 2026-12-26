// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BrandMark from '../app/components/BrandMark.vue'

describe('BrandMark', () => {
  it('draws the three bars, sized by the prop, following the colour scheme', () => {
    const w = mount(BrandMark, { props: { size: 20 } })
    expect(w.attributes('width')).toBe('20')
    expect(w.attributes('viewBox')).toBe('12 12 48 48')
    expect(w.findAll('rect')).toHaveLength(3)
    expect(w.findAll('rect').every((r) => r.attributes('fill')?.startsWith('light-dark('))).toBe(true)
  })

  it('draws the app icon tile on request: Deep ground and three bars', () => {
    const w = mount(BrandMark, { props: { tile: true } })
    expect(w.attributes('viewBox')).toBe('0 0 72 72')
    expect(w.attributes('width')).toBe('24')
    expect(w.findAll('rect')).toHaveLength(4)
  })
})
