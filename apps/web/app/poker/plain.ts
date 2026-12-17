/**
 * "Plain cards" (change poker-deck-studio, task 1.4): a person's own choice to see labels without pictures. It is kept by the poker pages in their
 * own key, not in the shared settings, which every page loads. It changes this screen only: nothing is written into a room.
 */
export const PLAIN_KEY = 'retroboard:poker:plain'

type Store = Pick<Storage, 'getItem' | 'setItem'>

const storage = (): Store | null => {
  try {
    return localStorage
  } catch {
    return null
  }
}

/** Off unless this browser says on; a browser that keeps nothing (a private window) says off. */
export function readPlain(store: Store | null = storage()): boolean {
  try {
    return store?.getItem(PLAIN_KEY) === '1'
  } catch {
    return false
  }
}

export function writePlain(on: boolean, store: Store | null = storage()): void {
  try {
    store?.setItem(PLAIN_KEY, on ? '1' : '0')
  } catch {
    /* kept for this page only */
  }
}

const plain = ref(false)
let loaded = false

/** The one value every card of the page reads; read from the browser at the first use on the client. */
export function usePlainCards() {
  if (!loaded && import.meta.client) {
    loaded = true
    plain.value = readPlain()
  }
  return {
    plain,
    set: (on: boolean) => {
      plain.value = on
      writePlain(on)
    },
  }
}
