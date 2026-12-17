/**
 * "How others see me" (change profile-avatars-and-team-space, 3.3): what a participant shows of themselves.
 * Pure rules; the picker, the preview and the storage live in the web app.
 */
export const APPEARANCES = ['icon-name', 'name', 'icon', 'anonymous'] as const
export type Appearance = (typeof APPEARANCES)[number]

/** A value from storage or from another client: anything unknown is ignored (newer clients may add modes). */
export function parseAppearance(value: unknown): Appearance | null {
  return APPEARANCES.find((a) => a === value) ?? null
}

/** The name goes out with "icon and name" and "name only"; "icon only" and "anonymous" keep it on this device. */
export const sharesName = (a: Appearance): boolean => a === 'icon-name' || a === 'name'

/** The avatar goes out with "icon and name" and "icon only"; "name only" shows text, "anonymous" a neutral badge. */
export const sharesIcon = (a: Appearance): boolean => a === 'icon-name' || a === 'icon'

/** People who never chose a mode: their old "show my name" switch decides. */
export const defaultAppearance = (showName: boolean): Appearance => (showName ? 'icon-name' : 'anonymous')

/** The mode once the "show my name" switch moved: it never contradicts the mode that was picked. */
export function appearanceAfterShowName(current: Appearance, showName: boolean): Appearance {
  if (showName) return sharesName(current) ? current : 'icon-name'
  return current === 'icon' ? 'icon' : 'anonymous'
}

export interface PresenceLook {
  name: string | null
  showName: boolean
  hue?: number
  persona?: string
  look: Appearance
}

/** What the presence carries: only what the mode allows (an anonymous person sends no colour either). */
export function presenceLook(a: Appearance, name: string, hue: number | undefined, persona = ''): PresenceLook {
  const shared = sharesName(a) ? name.trim() : ''
  return {
    name: shared || null,
    showName: shared !== '',
    ...(a !== 'anonymous' && hue !== undefined ? { hue } : {}),
    ...(sharesIcon(a) && persona ? { persona } : {}),
    look: a,
  }
}

export interface Seen {
  icon: boolean
  name: string | null
  neutral: boolean
}

/** What the others draw for a participant, from the mode and the name that reached them (the preview uses it too). */
export function seenAs(a: Appearance, name: string | null): Seen {
  const n = name?.trim() || null
  return { icon: sharesIcon(a), name: sharesName(a) ? n : null, neutral: a === 'anonymous' }
}
