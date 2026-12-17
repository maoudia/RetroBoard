import { describe, expect, it } from 'vitest'
import { createFaviconAdapter, type FaviconHost } from '../app/utils/favicon'

const host = () => {
  const calls: (string | null)[] = []
  const rendered: string[] = []
  const h: FaviconHost = {
    render: async (label) => {
      rendered.push(label)
      return label === 'bad' ? null : `data:${label}`
    },
    setHref: (href) => {
      calls.push(href)
    },
  }
  return { h, calls, rendered }
}

describe('favicon adapter', () => {
  it('shows a count, caps it at 9+, and restores on zero', async () => {
    const { h, calls } = host()
    const f = createFaviconAdapter(h)
    await f.show(2)
    await f.show(12)
    await f.show(0)
    expect(calls).toEqual(['data:2', 'data:9+', null])
  })

  it('draws a label once and reuses it, and ignores a repeated count', async () => {
    const { h, calls, rendered } = host()
    const f = createFaviconAdapter(h)
    await f.show(3)
    await f.show(3)
    await f.restore()
    await f.show(3)
    expect(rendered).toEqual(['3'])
    expect(calls).toEqual(['data:3', null, 'data:3'])
  })

  it('drops a stale draw when the count changed meanwhile', async () => {
    const { h, calls } = host()
    const f = createFaviconAdapter(h)
    await Promise.all([f.show(1), f.show(0)])
    expect(calls.at(-1)).toBeNull()
    expect(calls).not.toContain('data:1')
  })
})
