import { getTheme } from '@retroboard/themes'
import { applyTheme } from '~/utils/theme'

/**
 * The landing is the brand page (change landing-redesign): it shows the Studio theme whatever board theme is set, in the
 * visitor's light or dark variant (their setting, else the device's), and puts the page's own theme back when it goes.
 */
export function useLandingTheme() {
  const settings = useSettingsStore()
  const theme = useThemeStore()
  const paint = () => {
    const pref = settings.s.variant
    const dark = pref === 'dark' || (pref !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
    applyTheme(getTheme('studio'), dark ? 'dark' : 'light')
  }
  paint()
  // After the theme store's own watcher, so the visitor's toggle repaints Studio, not the board theme.
  watch(() => settings.s.variant, paint, { flush: 'post' })
  onBeforeUnmount(() => applyTheme(theme.theme, theme.variant))
}
