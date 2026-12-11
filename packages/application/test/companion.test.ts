import { describe, expect, it } from 'vitest'
import { cleanLine, COMPANION_PERSONAS, companionLine, companionPrompt, type LlmPort, personaForTheme, resolvePersona } from '../src'

const llm = (answer: string | Error, asked: { prompt?: string; system?: string }[] = []): LlmPort => ({
  id: 'local', available: async () => true, stream: async function* () { /* unused */ },
  complete: async (prompt, o) => { asked.push({ prompt, system: o?.system }); if (answer instanceof Error) throw answer; return answer },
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
    expect(await companionLine(llm('"Hoist the votes!"', asked), voice, 'Vote', 'en')).toEqual({ text: 'Hoist the votes!', source: 'model' })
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
