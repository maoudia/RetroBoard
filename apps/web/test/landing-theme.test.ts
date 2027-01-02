// @vitest-environment happy-dom
import { createPinia, defineStore, setActivePinia } from 'pinia'
import { computed, createApp, defineComponent, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const applyTheme = vi.hoisted(() => vi.fn())
vi.mock('~/utils/theme', () => ({ applyTheme }))
vi.mock('@retroboard/themes', () => ({
  DEFAULT_THEME_ID: 'studio',
  getTheme: (id: string) => ({ id, scheme: 'dark', loadFonts: async () => undefined }),
}))

const settings = reactive({ s: { variant: 'theme' } })
let dark = false

beforeEach(() => {
  applyTheme.mockClear()
  settings.s.variant = 'theme'
  setActivePinia(createPinia())
  for (const [k, v] of Object.entries({ computed, defineStore, ref, watch, onBeforeUnmount })) vi.stubGlobal(k, v)
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('wearLook', (variant: () => string) => expect(variant()).toMatch(/light|dark/))
  vi.stubGlobal('matchMedia', () => ({ matches: dark }))
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  const { useThemeStore } = await import('../app/stores/theme')
  const { useLandingTheme } = await import('../app/composables/useLandingTheme')
  vi.stubGlobal('useThemeStore', useThemeStore)
  const theme = useThemeStore()
  await theme.use('noel')
  const app = createApp(
    defineComponent({
      setup() {
        useLandingTheme()
        return () => null
      },
    }),
  )
  app.mount(document.createElement('div'))
  await nextTick()
  return { app, theme }
}
const last = () => {
  const [theme, variant] = applyTheme.mock.lastCall!
  return [theme.id, variant]
}

it('shows Studio in the device variant, follows the visitor setting and gives the board theme back', async () => {
  dark = false
  const { app } = await open()
  expect(last()).toEqual(['studio', 'light'])
  settings.s.variant = 'dark'
  await nextTick()
  expect(last()).toEqual(['studio', 'dark'])
  settings.s.variant = 'theme'
  app.unmount()
  await nextTick()
  expect(last()).toEqual(['noel', 'dark'])
})

it('stays in Studio when the theme of the next board is set or set again under it', async () => {
  const { app, theme } = await open()
  for (const id of ['noel', 'cyber']) {
    await theme.use(id)
    expect(last()[0]).toBe('studio')
  }
  app.unmount()
  await nextTick()
  expect(last()[0]).toBe('cyber')
})
