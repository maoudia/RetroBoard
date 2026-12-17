import { migrateSystemNotify } from '@retroboard/application'

export type ThemeVariantPref = 'theme' | 'light' | 'dark' | 'system'

/** Settings stored by older versions: the personal theme ('themeMode', 'myTheme') is gone. */
export function migrate(stored: Record<string, unknown>): Record<string, unknown> {
  const { themeMode: _mode, myTheme: _mine, ...rest } = migrateSystemNotify(stored)
  const variant = rest.variant
  if (variant !== undefined && !['theme', 'light', 'dark', 'system'].includes(variant as string)) delete rest.variant
  if (rest.uiMode !== undefined && rest.uiMode !== 'simple' && rest.uiMode !== 'advanced') delete rest.uiMode
  // "While the tab is open" (0) is gone: a board must survive closing the tab, or it is lost when nobody else is online.
  if (rest.retentionDays === 0) rest.retentionDays = -1
  // The notification centre: an unknown privacy level falls back to the safe one, a stored category map must be a plain object.
  if (rest.attnPrivacy !== undefined && !['private', 'names', 'full'].includes(rest.attnPrivacy as string))
    delete rest.attnPrivacy
  if (
    rest.attnCats !== undefined &&
    (typeof rest.attnCats !== 'object' || rest.attnCats === null || Array.isArray(rest.attnCats))
  )
    delete rest.attnCats
  if (rest.attnDndUntil !== undefined && typeof rest.attnDndUntil !== 'number') delete rest.attnDndUntil
  return rest as Record<string, unknown>
}
