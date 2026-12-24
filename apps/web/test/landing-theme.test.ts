// @vitest-environment happy-dom
import { createApp, defineComponent, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const applyTheme = vi.hoisted(() => vi.fn())
vi.mock('~/utils/theme', () => ({ applyTheme }))
vi.mock('@retroboard/themes', () => ({ getTheme: (id: string) => ({ id }) }))

const settings = reactive({ s: { variant: 'theme' } })
const board = { theme: { id: 'noel' }, variant: 'dark' }
let dark = false

beforeEach(() => {
  applyTheme.mockClear()
  settings.s.variant = 'theme'
  dark = false
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('useThemeStore', () => board)
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return dark
    },
  }))
})
afterEach(() => vi.unstubAllGlobals())

async function run() {
  const { useLandingTheme } = await import('../app/composables/useLandingTheme')
  const app = createApp(
    defineComponent({
      setup() {
        useLandingTheme()
        return () => null
      },
    }),
  )
  app.mount(document.createElement('div'))
  return app
}

it('shows Studio in the device variant, follows the visitor setting and gives the board theme back', async () => {
  dark = true
  const app = await run()
  expect(applyTheme).toHaveBeenLastCalledWith({ id: 'studio' }, 'dark')
  settings.s.variant = 'light'
  await nextTick()
  expect(applyTheme).toHaveBeenLastCalledWith({ id: 'studio' }, 'light')
  dark = false
  settings.s.variant = 'system'
  await nextTick()
  expect(applyTheme).toHaveBeenLastCalledWith({ id: 'studio' }, 'light')
  app.unmount()
  expect(applyTheme).toHaveBeenLastCalledWith(board.theme, 'dark')
})
