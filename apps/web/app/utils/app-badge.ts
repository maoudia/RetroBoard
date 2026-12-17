/** The part of `navigator` the badge needs: installed apps on Chromium and Safari have it, Firefox does not. */
export interface BadgeHost {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

export const canBadge = (nav: BadgeHost): boolean =>
  typeof nav.setAppBadge === 'function' && typeof nav.clearAppBadge === 'function'

/** Mirrors the attention count on the installed app's icon. Feature detected: without the API every call is a no-op; a refusal is ignored. */
export function createBadgeAdapter(nav: BadgeHost) {
  let shown = 0
  async function show(count: number): Promise<void> {
    if (!canBadge(nav) || count === shown) return
    shown = count
    try {
      if (count > 0) await nav.setAppBadge!(count)
      else await nav.clearAppBadge!()
    } catch {
      /* the badge is a courtesy: an uninstalled page or a blocked call changes nothing else */
    }
  }
  return { show, restore: () => show(0) }
}
