import type { Peer } from '@retroboard/domain'

/** Fallback hue from a name, only until the participant's own chosen hue has arrived. */
export const nameHue = (n: string | null): number => {
  let h = 0
  for (const c of n ?? 'x') h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

/** The hue a participant chose in the profile (broadcast on connect), else the name fallback. */
export const peerHue = (p: Pick<Peer, 'hue' | 'name'>): number => p.hue ?? nameHue(p.name)

/** Same swatch as the profile dialog avatar picker. */
export const hueBg = (h: number): { background: string } => ({ background: `hsl(${h} 75% 78%)` })

/** Friendly stand-ins for a participant without a name: Lucide icons already in the bundle, never a "?" (change profile-avatars-and-team-space, 3.2). */
export const PERSONA_ICONS = [
  'cat',
  'dog',
  'bird',
  'fish',
  'rabbit',
  'squirrel',
  'turtle',
  'snail',
  'rat',
  'panda',
  'origami',
  'ghost',
  'shell',
  'feather',
  'worm',
  'paw-print',
  'egg',
  'bot',
  'rocket',
  'crown',
  'flower-2',
  'tree-pine',
  'sun',
  'moon',
  'star',
  'anchor',
  'gem',
  'leaf',
  'flame',
  'coffee',
  'pizza',
  'bug',
] as const

/** The first sixteen go with a colour when nobody picked one: adding personas never changes anyone's default. */
const AUTO_PERSONAS = 16

/** A persona id from storage or another client, or '' for "follow my colour" (unknown ids are ignored: a newer client may add some). */
export const parsePersona = (v: unknown): string => PERSONA_ICONS.find((p) => p === v) ?? ''

/** The persona that goes with a colour: the same swatch always shows the same icon, and the profile's eight swatches each have their own. */
export const personaOf = (hue: number): string => `lucide:${PERSONA_ICONS[Math.floor(hue / 11) % AUTO_PERSONAS]!}`

export type Face = { kind: 'initial'; text: string } | { kind: 'icon'; icon: string }

/** A chosen persona, else initials with a name, else the persona of the colour. */
export function faceOf(name: string | null | undefined, hue: number, persona?: string): Face {
  const chosen = parsePersona(persona)
  if (chosen) return { kind: 'icon', icon: `lucide:${chosen}` }
  const first = [...(name ?? '').trim()][0]
  return first ? { kind: 'initial', text: first.toUpperCase() } : { kind: 'icon', icon: personaOf(hue) }
}
