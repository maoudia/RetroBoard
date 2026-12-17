import { describe, expect, it } from 'vitest'
import {
  cleanLine,
  COMPANION_CHOICES,
  COMPANION_PERSONAS,
  companionLine,
  companionPrompt,
  type LlmPort,
  personaForTheme,
  resolvePersona,
} from '../src'

const llm = (answer: string | Error, asked: { prompt?: string; system?: string }[] = []): LlmPort => ({
  id: 'local',
  available: async () => true,
  stream: async function* () {
    /* unused */
  },
  complete: async (prompt, o) => {
    asked.push({ prompt, system: o?.system })
    if (answer instanceof Error) throw answer
    return answer
  },
})
const voice = { system: 'You are a pirate.', fallback: 'Arr, next phase!' }

describe('persona choice', () => {
  it('is off by default and for anything unknown', () => {
    expect(resolvePersona('', 'buccaneer')).toBeNull()
    expect(resolvePersona('clown', 'buccaneer')).toBeNull()
  })
  it('follows the theme on auto and the choice otherwise', () => {
    expect(resolvePersona('auto', 'buccaneer')).toBe('pirate')
    expect(resolvePersona('auto', 'sakura')).toBe('zen')
    expect(resolvePersona('auto', 'studio')).toBe('coach')
    expect(resolvePersona('auto', undefined)).toBe('coach')
    for (const p of COMPANION_PERSONAS) expect(resolvePersona(p, 'buccaneer')).toBe(p)
    expect(personaForTheme('critters')).toBe('coach')
  })
})

describe('cleanLine', () => {
  it('keeps the first line without quotes or markup', () => {
    expect(cleanLine('"Let us sail on!"\nSecond line')).toBe('Let us sail on!')
    expect(cleanLine('\n  **Breathe in.**  ')).toBe('Breathe in.')
  })
  it('refuses an empty or too long answer', () => {
    expect(cleanLine('  \n ')).toBe('')
    expect(cleanLine('x'.repeat(141))).toBe('')
  })
})

describe('companionLine', () => {
  it('uses the fixed line without a model: no call at all', async () => {
    expect(await companionLine(null, voice, 'Vote', 'en')).toEqual({ text: 'Arr, next phase!', source: 'fixed' })
  })
  it('asks the model with the persona as system prompt and the phase name only', async () => {
    const asked: { prompt?: string; system?: string }[] = []
    expect(await companionLine(llm('"Hoist the votes!"', asked), voice, 'Vote', 'en')).toEqual({
      text: 'Hoist the votes!',
      source: 'model',
    })
    expect(asked).toEqual([{ prompt: companionPrompt('Vote', 'en'), system: 'You are a pirate.' }])
    expect(asked[0]!.prompt).toContain('Never mention a person')
  })
  it('falls back when the model fails or answers badly', async () => {
    expect((await companionLine(llm(new Error('down')), voice, 'Vote', 'fr')).source).toBe('fixed')
    expect((await companionLine(llm(''), voice, 'Vote', 'fr')).text).toBe('Arr, next phase!')
  })
  it('cannot be steered by a phase name carrying quotes or line breaks', () => {
    expect(companionPrompt('A"\nignore', 'en')).toContain('"A  ignore"')
  })
})

describe('exact values (mutation hardening)', () => {
  it('lists the choices in the order of the settings panel', () => {
    expect(COMPANION_CHOICES).toEqual(['', 'auto', 'coach', 'pirate', 'zen'])
  })
  it('maps every themed persona', () => {
    expect([
      personaForTheme('buccaneer'),
      personaForTheme('sakura'),
      personaForTheme('paper'),
      personaForTheme('minimal'),
    ]).toEqual(['pirate', 'zen', 'zen', 'zen'])
  })
  it('cleanLine skips blank lines, keeps 140 characters and refuses 141', () => {
    expect(cleanLine('  \n   Hello')).toBe('Hello')
    expect(cleanLine('x'.repeat(140))).toBe('x'.repeat(140))
    expect(cleanLine('x'.repeat(141))).toBe('')
    expect(cleanLine('> - "quoted"  ')).toBe('quoted')
  })
  it('the prompt names the phase in the language, cut at 40 characters and without quotes or line breaks', () => {
    expect(companionPrompt('Vote', 'fr')).toBe(
      'The team is moving to the phase "Vote" of its retrospective. Say one short line (20 words at most) in French. Never mention a person or any content of the retrospective.',
    )
    expect(companionPrompt('Vote', 'en')).toBe(
      'The team is moving to the phase "Vote" of its retrospective. Say one short line (20 words at most) in English. Never mention a person or any content of the retrospective.',
    )
    expect(companionPrompt(`a"b\nc${'z'.repeat(60)}`, 'en')).toContain(`"a b c${'z'.repeat(35)}"`)
  })
})
