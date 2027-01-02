import { DEFAULT_LOOK, LOOK_KEY, type Look, isNight, lookVars, parseLook } from '~/utils/look'
import { safeStorage } from '~/utils/storage'

const NAMES = Object.keys(lookVars({ ...DEFAULT_LOOK, hue: 1 }, 'light'))
const look = shallowRef<Look>({ ...DEFAULT_LOOK })

/** The knobs of the pages of the brand: what they say, and the page that follows them. */
export function useLook() {
  const settings = useSettingsStore()
  function set(part: Partial<Look>) {
    const before = isNight(look.value.hour)
    look.value = { ...look.value, ...part }
    safeStorage.set(LOOK_KEY, look.value)
    // The hour turns the light on or off when it crosses dawn or dusk; the switch of the bar still has the last word.
    if (part.hour !== undefined && isNight(part.hour) !== before)
      settings.patch({ variant: isNight(part.hour) ? 'dark' : 'light' })
  }
  function reset() {
    look.value = { ...DEFAULT_LOOK }
    safeStorage.remove(LOOK_KEY)
    settings.patch({ variant: 'system' })
  }
  return { look, set, reset }
}

/** Puts the look on the page while a page of the brand is on screen. */
export function wearLook(variant: () => 'light' | 'dark') {
  const root = document.documentElement
  const clear = () => {
    for (const n of NAMES) root.style.removeProperty(n)
    delete root.dataset.look
    delete root.dataset.material
  }
  look.value = parseLook(safeStorage.get(LOOK_KEY, null))
  watch(
    [look, variant],
    () => {
      clear()
      const vars = Object.entries(lookVars(look.value, variant()))
      for (const [k, v] of vars) root.style.setProperty(k, v)
      if (vars.length) root.dataset.look = ''
      if (look.value.material !== DEFAULT_LOOK.material) root.dataset.material = look.value.material
    },
    { immediate: true },
  )
  onBeforeUnmount(clear)
}
