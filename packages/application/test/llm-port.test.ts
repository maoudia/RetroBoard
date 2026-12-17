import { describe, expect, it } from 'vitest'
import { collect, detectProviders, isLocalUrl, type LlmPort, LOCAL_URL_DEFAULT } from '../src'

const fake = (id: LlmPort['id'], available: () => Promise<boolean>): LlmPort => ({
  id,
  available,
  complete: async () => '',
  stream: async function* () {
    yield 'a'
    yield 'b'
  },
})

describe('isLocalUrl', () => {
  it.each(['http://localhost:11434/v1', 'http://127.0.0.1:1234/v1', 'http://localhost'])('accepts %s', (u) =>
    expect(isLocalUrl(u)).toBe(true),
  )
  it.each([
    'https://api.openai.com/v1',
    'http://localhost.evil.com',
    'http://192.168.1.5:11434',
    'ftp://localhost',
    'xhttp://localhost',
    'see http://localhost',
    'https://localhost/v1',
    'http://[::1]:8080',
    'not a url',
    'http://user:pw@localhost',
    '',
  ])('refuses %s', (u) => expect(isLocalUrl(u)).toBe(false))
})

describe('detectProviders', () => {
  it('lists the providers that answer, in order, and survives one that throws', async () => {
    const ids = await detectProviders([
      fake('chrome', async () => true),
      fake('local', async () => {
        throw new Error('refused')
      }),
      fake('webllm', async () => true),
    ])
    expect(ids).toEqual(['chrome', 'webllm'])
  })
  it('is empty with no provider: the AI features stay hidden', async () => {
    expect(await detectProviders([])).toEqual([])
    expect(await detectProviders([fake('local', async () => false)])).toEqual([])
  })
})

describe('collect', () => {
  it('joins the deltas', async () => expect(await collect(fake('local', async () => true).stream('x'))).toBe('ab'))
})

describe('defaults', () => {
  it('points at the Ollama endpoint', () => expect(LOCAL_URL_DEFAULT).toBe('http://localhost:11434/v1'))
})
