/**
 * "Plain cards" (change poker-deck-studio, task 1.4): a person's own choice to see labels without pictures. It is a local setting
 * (`plainCards`, change poker-in-retroboard D15) and changes this screen only: nothing is written into a room.
 */
export const PLAIN_KEY = 'retroboard:poker:plain'

type Store = Pick<Storage, 'getItem' | 'removeItem'>

const storage = (): Store | null => {
  try {
    return localStorage
  } catch {
    return null
  }
}

/** Whether the key of the first version says on; the key is dropped once read, so the setting is the only place. A browser that keeps nothing says off. */
export function takeLegacyPlain(store: Store | null = storage()): boolean {
  try {
    const on = store?.getItem(PLAIN_KEY) === '1'
    if (store?.getItem(PLAIN_KEY) != null) store.removeItem(PLAIN_KEY)
    return on
  } catch {
    return false
  }
}

/** The one value every card of the page reads: the shared setting, with the answer of the first version carried over once. */
let migrated = false
export function usePlainCards() {
  const settings = useSettingsStore()
  if (import.meta.client && !migrated) {
    migrated = true
    if (takeLegacyPlain() && !settings.s.plainCards) settings.patch({ plainCards: true })
  }
  return {
    plain: computed(() => settings.s.plainCards),
    set: (on: boolean) => settings.patch({ plainCards: on }),
  }
}
