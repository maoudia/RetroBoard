import { parsePersona } from '~/utils/avatar'
import { safeStorage, randomId } from '~/utils/storage'
import {
  type Appearance,
  appearanceAfterShowName,
  defaultAppearance,
  parseAppearance,
  presenceLook,
  sharesName,
} from '@retroboard/application'
import type { Identity } from '~/transport'

const KEY = 'retroboard:identity'
interface Saved {
  cid: string
  name: string
  showName: boolean
  named: boolean
  nudgeOff?: boolean
  look?: Appearance
}

export const useIdentityStore = defineStore('identity', () => {
  const cid = ref('')
  const name = ref('')
  const showName = ref(false)
  /** True once the person has seen the name dialog (even if they left it empty). */
  const named = ref(false)
  /** "Don't ask again" on the name suggestion: every board of this browser. */
  const nudgeOff = ref(false)
  /** How others see me (change profile-avatars-and-team-space, 3.3); absent until chosen, then the old "show my name" switch decides. */
  const chosenLook = ref<Appearance | null>(null)
  const look = computed<Appearance>(() => chosenLook.value ?? defaultAppearance(showName.value))

  function load() {
    const saved = safeStorage.get<Partial<Saved>>(KEY, {})
    cid.value = saved.cid && saved.cid.length >= 16 ? saved.cid : randomId(16)
    name.value = saved.name ?? ''
    showName.value = saved.showName ?? false
    named.value = saved.named ?? false
    nudgeOff.value = saved.nudgeOff ?? false
    chosenLook.value = parseAppearance(saved.look)
    persist()
  }

  function persist() {
    safeStorage.set(KEY, {
      cid: cid.value,
      name: name.value,
      showName: showName.value,
      named: named.value,
      nudgeOff: nudgeOff.value,
      ...(chosenLook.value ? { look: chosenLook.value } : {}),
    } satisfies Saved)
  }

  function set(next: { name: string; showName: boolean }) {
    name.value = next.name.trim().slice(0, 24)
    if (chosenLook.value) chosenLook.value = appearanceAfterShowName(chosenLook.value, next.showName)
    showName.value = next.showName
    named.value = true
    persist()
  }

  /** The picker of "how others see me": the mode decides whether the name is shared. */
  function setLook(next: Appearance) {
    chosenLook.value = next
    showName.value = sharesName(next) && name.value.trim() !== ''
    named.value = true
    persist()
  }

  function stopNudging() {
    nudgeOff.value = true
    persist()
  }

  /** Display choices that came from another device (the synced list of identity keys, never `cid`). */
  function applySynced(
    v: Partial<{ name: string; showName: boolean; named: boolean; nudgeOff: boolean; look: string }>,
  ) {
    if (typeof v.name === 'string') name.value = v.name.slice(0, 24)
    if (typeof v.showName === 'boolean') showName.value = v.showName
    if (typeof v.named === 'boolean') named.value = v.named
    if (typeof v.nudgeOff === 'boolean') nudgeOff.value = v.nudgeOff
    if (typeof v.look === 'string') chosenLook.value = parseAppearance(v.look)
    persist()
  }

  const settings = useSettingsStore()
  /** Until a mode is chosen the identity travels as before; once chosen, the mode decides what leaves this device. */
  const identity = computed<Identity>(() => {
    const persona = parsePersona(settings.s.persona)
    if (!chosenLook.value)
      return {
        cid: cid.value,
        name: name.value,
        showName: showName.value,
        hue: settings.s.avatarHue,
        ...(persona ? { persona } : {}),
      }
    const shared = presenceLook(chosenLook.value, name.value, settings.s.avatarHue, persona)
    return {
      cid: cid.value,
      name: name.value,
      showName: shared.showName,
      ...(shared.hue !== undefined ? { hue: shared.hue } : {}),
      ...(shared.persona ? { persona: shared.persona } : {}),
      look: shared.look,
    }
  })
  return {
    cid,
    name,
    showName,
    named,
    nudgeOff,
    look,
    chosenLook,
    identity,
    setLook,
    load,
    set,
    stopNudging,
    applySynced,
  }
})
