import { createLocalSealer } from './device-key'
import { type SealedStorage, createSealedStorage } from './sealed-storage'

/** The storage of this tab, or nothing where the browser refuses it. */
export function tabStorage(): Storage | undefined {
  try {
    return sessionStorage
  } catch {
    return undefined
  }
}
/** Values sealed with the device key for this tab; nothing where the browser refuses one or the other. */
export function sealedTabStorage(): SealedStorage | undefined {
  const tab = tabStorage()
  return typeof indexedDB === 'undefined' || !tab ? undefined : createSealedStorage(createLocalSealer(), tab)
}
