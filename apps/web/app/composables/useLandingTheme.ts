/**
 * The landing is the brand page (change landing-redesign): it shows the Studio theme whatever board theme is set, in the
 * visitor's light or dark variant (their setting, else the device's), and the theme store puts the page's own theme back when it goes.
 */
export function useLandingTheme() {
  const theme = useThemeStore()
  theme.brand++
  wearLook(() => theme.variant)
  onBeforeUnmount(() => theme.brand--)
}
