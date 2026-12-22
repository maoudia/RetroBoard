/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made Nuxt doubles */
import { computed, unref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import site from '../site.json'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function metaFor(path: string, locale: string) {
  let head: any
  vi.stubGlobal('defineNuxtPlugin', (fn: unknown) => fn)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useRoute', () => ({ path }))
  vi.stubGlobal('useT', () => ({ t: (k: string) => `t:${k}`, locale: { value: locale } }))
  vi.stubGlobal('useHead', (h: unknown) => (head = h))
  ;((await import('../app/plugins/share-meta')).default as () => void)()
  return Object.fromEntries(head.meta.map((m: any) => [m.property ?? m.name, unref(m.content)]))
}

describe('share metadata plugin', () => {
  it('shares the name, the description and the image of a public page', async () => {
    const m = await metaFor('/', 'en')
    expect(m).toEqual({
      'og:type': 'website',
      'og:site_name': 't:brand.name',
      'og:title': 't:brand.name',
      'og:locale': 'en_US',
      'twitter:card': 'summary_large_image',
      'og:description': 't:share.description',
      'og:image': `${site.origin}/og/en.png`,
      'twitter:image': `${site.origin}/og/en.png`,
    })
  })

  it('shares the name only on a private page', async () => {
    const m = await metaFor('/board/some-room', 'fr')
    expect(m['og:locale']).toBe('fr_FR')
    expect(m['twitter:card']).toBe('summary')
    expect(m['og:description']).toBeUndefined()
    expect(m['og:image']).toBeUndefined()
    expect(m['twitter:image']).toBeUndefined()
  })
})
