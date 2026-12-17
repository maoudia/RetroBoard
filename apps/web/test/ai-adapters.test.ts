import { collect } from '@retroboard/application'
import { describe, expect, it, vi } from 'vitest'
import { chromePromptApi, type LanguageModelApi } from '../app/adapters/ai/chrome-prompt'
import { openAiCompatibleLocal, sseDeltas } from '../app/adapters/ai/openai-local'
import { webLlm } from '../app/adapters/ai/webllm'

const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response
const sse = (lines: string[]) =>
  ({
    ok: true,
    status: 200,
    body: new ReadableStream({
      start(c) {
        for (const l of lines) c.enqueue(new TextEncoder().encode(`${l}\n`))
        c.close()
      },
    }),
  }) as unknown as Response

describe('openAiCompatibleLocal', () => {
  it('completes through chat/completions with the first installed model and the system prompt', async () => {
    const calls: { url: string; body?: { model: string; messages: { role: string }[]; stream: boolean } }[] = []
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : undefined })
      return url.endsWith('/models')
        ? json({ data: [{ id: 'llama3' }] })
        : json({ choices: [{ message: { content: 'hello' } }] })
    }) as unknown as typeof globalThis.fetch
    const p = openAiCompatibleLocal({ baseUrl: 'http://localhost:11434/v1/', fetch })
    expect(await p.complete('hi', { system: 'be kind' })).toBe('hello')
    const post = calls.find((c) => c.url.endsWith('/chat/completions'))!
    expect(post.url).toBe('http://localhost:11434/v1/chat/completions')
    expect(post.body).toMatchObject({ model: 'llama3', stream: false })
    expect(post.body!.messages.map((m) => m.role)).toEqual(['system', 'user'])
  })

  it('streams the deltas of the server-sent events', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('/models')
        ? json({ data: [{ id: 'm' }] })
        : sse([
            'data: {"choices":[{"delta":{"content":"He"}}]}',
            '',
            'data: {"choices":[{"delta":{"content":"llo"}}]}',
            'data: [DONE]',
          ]),
    ) as unknown as typeof globalThis.fetch
    expect(
      await collect(openAiCompatibleLocal({ baseUrl: 'http://127.0.0.1:1234/v1', model: 'm', fetch }).stream('hi')),
    ).toBe('Hello')
  })

  it('is unavailable when the server is down or the model list is refused, and never throws', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof globalThis.fetch
    expect(await openAiCompatibleLocal({ baseUrl: 'http://localhost:11434/v1', fetch: down }).available()).toBe(false)
    const refused = vi.fn(async () => json({}, false)) as unknown as typeof globalThis.fetch
    expect(await openAiCompatibleLocal({ baseUrl: 'http://localhost:11434/v1', fetch: refused }).available()).toBe(
      false,
    )
  })

  it('refuses a remote address: nothing is sent', async () => {
    const fetch = vi.fn() as unknown as typeof globalThis.fetch
    const p = openAiCompatibleLocal({ baseUrl: 'https://api.example.com/v1', fetch })
    expect(await p.available()).toBe(false)
    await expect(p.complete('secret board text')).rejects.toThrow(/localhost/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('reports a server error and an empty model list', async () => {
    const err = vi.fn(async () => json({ data: [{ id: 'm' }] }, false)) as unknown as typeof globalThis.fetch
    await expect(
      openAiCompatibleLocal({ baseUrl: 'http://localhost:1/v1', model: 'm', fetch: err }).complete('x'),
    ).rejects.toThrow(/HTTP 500/)
    const none = vi.fn(async () => json({ data: [] })) as unknown as typeof globalThis.fetch
    await expect(
      openAiCompatibleLocal({ baseUrl: 'http://localhost:1/v1', fetch: none }).complete('x'),
    ).rejects.toThrow(/no model/)
  })
})

describe('sseDeltas', () => {
  it('skips comments, partial JSON and empty deltas', () => {
    expect(
      sseDeltas([
        ': ping',
        'data: {"choices":[{"delta":{}}]}',
        'data: {bad',
        'data: {"choices":[{"delta":{"content":"x"}}]}',
      ]),
    ).toEqual(['x'])
  })
})

describe('chromePromptApi', () => {
  const session = () => ({
    prompt: vi.fn(async () => 'answer'),
    promptStreaming: vi.fn(async function* () {
      yield 'a'
      yield 'b'
    }),
    destroy: vi.fn(),
  })
  const api = (
    availability: Awaited<ReturnType<LanguageModelApi['availability']>>,
    s = session(),
  ): LanguageModelApi & { s: ReturnType<typeof session> } =>
    ({ availability: async () => availability, create: vi.fn(async () => s), s }) as never

  it('is unavailable without the API or when the browser says so', async () => {
    expect(await chromePromptApi(undefined).available()).toBe(false)
    expect(await chromePromptApi(api('unavailable')).available()).toBe(false)
    expect(await chromePromptApi(api('downloadable')).available()).toBe(true)
    expect(await chromePromptApi(api('available')).available()).toBe(true)
  })
  it('completes with the system prompt and frees the session', async () => {
    const a = api('available')
    expect(await chromePromptApi(a).complete('hi', { system: 'be kind' })).toBe('answer')
    expect(a.create).toHaveBeenCalledWith(
      expect.objectContaining({ initialPrompts: [{ role: 'system', content: 'be kind' }] }),
    )
    expect(a.s.destroy).toHaveBeenCalled()
  })
  it('streams and frees the session', async () => {
    const a = api('available')
    expect(await collect(chromePromptApi(a).stream('hi'))).toBe('ab')
    expect(a.s.destroy).toHaveBeenCalled()
  })
  it('throws a clear error without the API', async () => {
    await expect(chromePromptApi(undefined).complete('x')).rejects.toThrow(/not available/)
  })
})

describe('webLlm', () => {
  it('is unavailable without a loader and loads the engine only once, on first use', async () => {
    expect(await webLlm().available()).toBe(false)
    await expect(webLlm().complete('x')).rejects.toThrow(/not available/)
    const load = vi.fn(async () => ({
      chat: async function* () {
        yield 'o'
        yield 'k'
      },
    }))
    const p = webLlm(load)
    expect(await p.available()).toBe(true)
    expect(load).not.toHaveBeenCalled()
    expect(await p.complete('x')).toBe('ok')
    await p.complete('y')
    expect(load).toHaveBeenCalledTimes(1)
  })
})
