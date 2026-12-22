import { isLocalUrl, type LlmOptions, type LlmPort } from '@retroboard/application'
import { sig } from './signal'

/**
 * Ollama, LM Studio and the like through the OpenAI-compatible API, on this machine only (change
 * local-ai-companion). The user configures CORS on their own server; the base URL must be localhost.
 */
export interface OpenAiLocalConfig {
  baseUrl: string
  model?: string
  fetch?: typeof fetch
}

const messages = (prompt: string, system?: string) => [
  ...(system ? [{ role: 'system', content: system }] : []),
  { role: 'user', content: prompt },
]

/** The text deltas of the lines of a server-sent-events body (`data: {json}`, `data: [DONE]`). */
export function sseDeltas(lines: readonly string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') continue
    try {
      const d = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content
      if (d) out.push(d)
    } catch {
      /* a partial or foreign line carries nothing to show */
    }
  }
  return out
}

export function openAiCompatibleLocal(cfg: OpenAiLocalConfig): LlmPort {
  const base = cfg.baseUrl.replace(/\/+$/, '')
  const doFetch = cfg.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const guard = () => {
    if (!isLocalUrl(base)) throw new Error('local provider: the address must be localhost')
  }
  let model = cfg.model
  async function pickModel(signal?: AbortSignal): Promise<string> {
    if (model) return model
    const res = await doFetch(`${base}/models`, { signal })
    const first = ((await res.json()) as { data?: { id: string }[] }).data?.[0]?.id
    if (!first) throw new Error('local provider: no model is installed')
    return (model = first)
  }
  async function post(prompt: string, stream: boolean, opts?: LlmOptions): Promise<Response> {
    guard()
    const res = await doFetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: sig(opts),
      body: JSON.stringify({ model: await pickModel(sig(opts)), messages: messages(prompt, opts?.system), stream }),
    })
    if (!res.ok) throw new Error(`local provider: HTTP ${res.status}`)
    return res
  }
  return {
    id: 'local',
    async available() {
      if (!isLocalUrl(base)) return false
      try {
        return (await doFetch(`${base}/models`)).ok
      } catch {
        return false
      }
    },
    async complete(prompt, opts) {
      const body = (await (await post(prompt, false, opts)).json()) as {
        choices?: { message?: { content?: string } }[]
      }
      return body.choices?.[0]?.message?.content ?? ''
    },
    async *stream(prompt, opts) {
      const reader = (await post(prompt, true, opts)).body?.getReader()
      if (!reader) return
      const dec = new TextDecoder()
      let rest = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const lines = (rest + dec.decode(value, { stream: true })).split('\n')
        rest = lines.pop() as string
        yield* sseDeltas(lines)
      }
      yield* sseDeltas([rest])
    },
  }
}
