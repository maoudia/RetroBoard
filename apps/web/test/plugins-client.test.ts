// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made Nuxt doubles */
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  vi.doUnmock('~/i18n')
})

async function capabilities(secure: boolean, crypto: unknown, ws: unknown) {
  let guard: any
  vi.stubGlobal('defineNuxtPlugin', (fn: () => void) => fn)
  vi.stubGlobal('useRouter', () => ({ beforeEach: (g: unknown) => (guard = g) }))
  vi.stubGlobal('isSecureContext', secure)
  vi.stubGlobal('crypto', crypto)
  vi.stubGlobal('WebSocket', ws)
  const plugin = (await import('../app/plugins/capabilities.client')).default as () => void
  plugin()
  return guard
}

describe('capabilities plugin', () => {
  it('lets a capable browser through untouched', async () => {
    expect(await capabilities(true, { subtle: {} }, function () {})).toBeUndefined()
  })
  it('sends an incapable browser from the board pages to /unsupported', async () => {
    for (const args of [
      [false, { subtle: {} }, function () {}],
      [true, undefined, function () {}],
      [true, { subtle: {} }, undefined],
    ] as const) {
      const guard = await capabilities(...args)
      expect(guard({ path: '/new' })).toBe('/unsupported')
      expect(guard({ path: '/boards' })).toBe('/unsupported')
      expect(guard({ path: '/' })).toBe(true)
      vi.resetModules()
    }
  })
})

describe('theme plugin', () => {
  async function run(serverRendered: boolean, lang: string, defaultTheme: string | undefined) {
    const calls: string[] = []
    const locale = { value: 'x' }
    let watched: (() => unknown)[] = []
    let resolved: (() => void)[] = []
    const settings = {
      s: { defaultTheme },
      apply: () => calls.push('apply'),
      applyLocale: () => calls.push('locale'),
    }
    const theme = { use: vi.fn(), brand: 0 }
    vi.doMock('~/i18n', () => ({ currentLocale: locale }))
    vi.stubGlobal('defineNuxtPlugin', (fn: unknown) => fn)
    vi.stubGlobal('useSettingsStore', () => settings)
    vi.stubGlobal('useLayoutStore', () => ({ cls: 'phone' }))
    vi.stubGlobal('useThemeStore', () => theme)
    vi.stubGlobal('useHead', () => undefined)
    vi.stubGlobal('watch', (...a: (() => unknown)[]) => (watched = a))
    document.documentElement.lang = lang
    const plugin = (await import('../app/plugins/theme.client')).default as (n: unknown) => void
    plugin({
      payload: { serverRendered },
      hook: (_n: string, f: () => void) => {
        resolved.push(f)
        return () => (resolved = resolved.filter((x) => x !== f))
      },
    })
    return { calls, locale, watched, theme, use: theme.use, resolve: () => resolved.forEach((f) => f()) }
  }
  it('takes the rendered language of a prerendered page and re-applies after the suspense', async () => {
    const r = await run(true, 'en', 'retro')
    expect(r.locale.value).toBe('en')
    r.resolve()
    expect(r.calls).toEqual(['apply', 'locale'])
    expect(r.watched[0]!()).toBe('phone')
    r.watched[1]!()
    expect(r.calls).toEqual(['apply', 'locale', 'apply'])
    expect(r.use).toHaveBeenCalledWith('retro', false)
  })
  it('keeps the locale for an unknown rendered language and falls back to the seasonal theme', async () => {
    const r = await run(true, 'de', undefined)
    expect(r.locale.value).toBe('x')
    expect(r.use).toHaveBeenCalledWith(expect.any(String), false)
  })
  it('holds Studio until the first page is there, once', async () => {
    const r = await run(false, 'fr', 'retro')
    expect(r.theme.brand).toBe(1)
    r.resolve()
    r.resolve()
    expect(r.theme.brand).toBe(0)
  })
  it('skips the hydration step when the page is not prerendered', async () => {
    const r = await run(false, 'fr', 'retro')
    r.resolve()
    expect(r.calls).toEqual(['apply'])
    expect(r.locale.value).toBe('x')
  })
})
