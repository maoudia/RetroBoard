import type { LlmOptions, LlmPort } from '@retroboard/application'
import { sig } from './signal'

/** The Prompt API of desktop Chrome (a built-in Gemini Nano, on device): `LanguageModel` (change local-ai-companion). */
interface Session {
  prompt(text: string, o?: { signal?: AbortSignal }): Promise<string>
  promptStreaming(text: string, o?: { signal?: AbortSignal }): AsyncIterable<string>
  destroy(): void
}
export interface LanguageModelApi {
  availability(): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>
  create(o?: { initialPrompts?: { role: string; content: string }[]; signal?: AbortSignal }): Promise<Session>
}

const create = (api: LanguageModelApi, opts?: LlmOptions) =>
  api.create({
    signal: sig(opts),
    ...(opts?.system ? { initialPrompts: [{ role: 'system', content: opts.system }] } : {}),
  })

export function chromePromptApi(
  api: LanguageModelApi | undefined = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel,
): LlmPort {
  return {
    id: 'chrome',
    // A model still to download counts as available: choosing the provider is the consent, the first answer downloads it.
    async available() {
      if (!api) return false
      try {
        return (await api.availability()) !== 'unavailable'
      } catch {
        return false
      }
    },
    async complete(prompt, opts) {
      if (!api) throw new Error('chrome provider: the Prompt API is not available')
      const s = await create(api, opts)
      try {
        return await s.prompt(prompt, { signal: sig(opts) })
      } finally {
        s.destroy()
      }
    },
    async *stream(prompt, opts) {
      if (!api) throw new Error('chrome provider: the Prompt API is not available')
      const s = await create(api, opts)
      try {
        yield* s.promptStreaming(prompt, { signal: sig(opts) })
      } finally {
        s.destroy()
      }
    },
  }
}
