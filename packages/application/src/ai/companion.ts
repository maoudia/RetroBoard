/**
 * Companion persona (changes local-ai-companion and funny-local-companion): a playful voice that comments on a phase
 * change. Pure: the voice (system prompt and fixed line) comes from the i18n dictionaries, so fr and en stay aligned.
 * It works without any model, from the fixed lines; with a local provider it asks for a fresh line. Only the name of the
 * phase goes to the model, never a note, an action or a participant name.
 */
import type { LlmPort } from './llm-port'
import { trimEdges } from './text'

export const COMPANION_PERSONAS = ['coach', 'pirate', 'zen'] as const
export type CompanionPersona = (typeof COMPANION_PERSONAS)[number]
/** '' = off (the default, and the mute), 'auto' = the persona of the board theme. */
export type CompanionChoice = '' | 'auto' | CompanionPersona

export const COMPANION_CHOICES: readonly CompanionChoice[] = ['', 'auto', ...COMPANION_PERSONAS]

/** The persona of each theme; a theme without one gets the coach. */
const BY_THEME: Record<string, CompanionPersona> = { buccaneer: 'pirate', sakura: 'zen', paper: 'zen', minimal: 'zen' }
export const personaForTheme = (themeId: string | null | undefined): CompanionPersona =>
  // Stryker disable next-line StringLiteral: any key that is no theme gives the coach
  BY_THEME[themeId ?? ''] ?? 'coach'

/** The persona to speak with, or null when the companion is off. An unknown stored value counts as off. */
export function resolvePersona(choice: string, themeId: string | null | undefined): CompanionPersona | null {
  if (choice === 'auto') return personaForTheme(themeId)
  return (COMPANION_PERSONAS as readonly string[]).includes(choice) ? (choice as CompanionPersona) : null
}

export interface CompanionVoice {
  /** Tone rules of the persona (a system prompt). */
  system: string
  /** The fixed line for this phase, used without a model or when the model fails. */
  fallback: string
}
export interface CompanionLine {
  text: string
  source: 'model' | 'fixed'
}

export const MAX_LINE = 140

/** One line, no quotes or markup, short enough for a bubble; empty when the answer is unusable. */
export function cleanLine(answer: string): string {
  const first =
    answer
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? ''
  const t = trimEdges(first, '"\'`*_ \t', '"\'`*_>- \t')
  return t.length <= MAX_LINE ? t : ''
}

export function companionPrompt(phaseName: string, lang: 'fr' | 'en') {
  return `The team is moving to the phase "${phaseName.replace(/["\n]/g, ' ').slice(0, 40)}" of its retrospective. Say one short line (20 words at most) in ${lang === 'fr' ? 'French' : 'English'}. Never mention a person or any content of the retrospective.`
}

/** The line to show: from the local model when there is one and it answers well, else the fixed line. Never throws. */
export async function companionLine(
  llm: LlmPort | null,
  voice: CompanionVoice,
  phaseName: string,
  lang: 'fr' | 'en',
): Promise<CompanionLine> {
  // Stryker disable next-line ConditionalExpression: without a model the call throws and the catch gives the same fixed line
  if (llm) {
    try {
      const text = cleanLine(await llm.complete(companionPrompt(phaseName, lang), { system: voice.system }))
      if (text) return { text, source: 'model' }
    } catch {
      /* the provider is gone or refuses: the fixed line is the answer */
    }
  }
  return { text: voice.fallback, source: 'fixed' }
}
