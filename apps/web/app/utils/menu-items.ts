/**
 * The tools a board's toolbar and a poker room's bar share, with one icon and one label key each (change poker-menu-parity).
 * Both surfaces read their icon and word from here; `apps/web/test/menu-parity.test.ts` fails when one of them stops using an item.
 */
export const SHARED_MENU = [
  { id: 'share', icon: 'lucide:share-2', labelKey: 'toolbar.share' },
  { id: 'chat', icon: 'lucide:message-circle', labelKey: 'chat.title' },
  { id: 'presenter', icon: 'lucide:presentation', labelKey: 'toolbar.presenter' },
  { id: 'export', icon: 'lucide:download', labelKey: 'toolbar.export' },
  { id: 'activity', icon: 'lucide:bell', labelKey: 'activity.title' },
] as const

export type SharedMenuId = (typeof SHARED_MENU)[number]['id']

/** The icon and the label key of a shared tool. */
export function menuItem(id: SharedMenuId) {
  return SHARED_MENU.find((m) => m.id === id)!
}
