import type { LlmOptions, LlmPort } from '@retroboard/application'
import { sig } from './signal'

/**
 * WebLLM in the browser, loaded lazily: the engine is a large download, so it is fetched only when the
 * participant chose this provider (change local-ai-companion). `load` brings the engine in; the composition root
 * passes none until the model-weights origin is allowed by the CSP (see docs/ai.md), so it is unavailable until then.
 */
export interface WebLlmEngine {
  chat(messages: { role: string; content: string }[], signal?: AbortSignal): AsyncIterable<string>
}
export type WebLlmLoader = () => Promise<WebLlmEngine>

export function webLlm(load?: WebLlmLoader): LlmPort {
  let engine: Promise<WebLlmEngine> | undefined
  const get = () => {
    if (!load) throw new Error('webllm provider: not available in this build')
    return (engine ??= load().catch((e) => {
      engine = undefined
      throw e
    }))
  }
  const msgs = (prompt: string, system?: string) => [
    ...(system ? [{ role: 'system', content: system }] : []),
    { role: 'user', content: prompt },
  ]
  async function* stream(prompt: string, opts?: LlmOptions) {
    yield* (await get()).chat(msgs(prompt, opts?.system), sig(opts))
  }
  return {
    id: 'webllm',
    available: async () => !!load,
    async complete(prompt, opts) {
      let out = ''
      for await (const d of stream(prompt, opts)) out += d
      return out
    },
    stream,
  }
}
