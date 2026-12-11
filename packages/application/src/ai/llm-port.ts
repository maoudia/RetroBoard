/**
 * Port of the local AI providers (change local-ai-companion). Board content goes only to the provider the
 * participant chose, on their own machine: an adapter never talks to a remote AI service. No provider means
 * the AI features are hidden and everything else works.
 */
export type LlmProviderId = 'chrome' | 'local' | 'webllm'

export interface LlmOptions {
  /** System prompt: the role and the rules of the answer. */
  system?: string
  /** An AbortSignal (the application layer has no DOM types): the adapters pass it on. */
  signal?: { readonly aborted: boolean }
}

export interface LlmPort {
  readonly id: LlmProviderId
  /** Can this provider answer now? Never throws: a missing or refusing provider is just unavailable. */
  available(): Promise<boolean>
  complete(prompt: string, opts?: LlmOptions): Promise<string>
  /** The answer in pieces (deltas), in order. */
  stream(prompt: string, opts?: LlmOptions): AsyncIterable<string>
}

/** Ollama's OpenAI-compatible endpoint; LM Studio uses http://localhost:1234/v1. */
export const LOCAL_URL_DEFAULT = 'http://localhost:11434/v1'

/** Only this machine over http: localhost or 127.0.0.1, exactly what the CSP allows. Anything else could be a remote AI service. */
export function isLocalUrl(value: string): boolean {
  // No URL class here (no DOM types): scheme, host, optional port, then a path; no credentials, no look-alike host such as localhost.evil.com.
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[^\s?#@]*)?$/.test(value)
}

/** The providers that can answer now, in the order given. */
export async function detectProviders(ports: readonly LlmPort[]): Promise<LlmProviderId[]> {
  // Stryker disable next-line ArrowFunction: undefined is as falsy as false
  const ok = await Promise.all(ports.map((p) => p.available().catch(() => false)))
  return ports.filter((_, i) => ok[i]).map((p) => p.id)
}

/** Text of a stream (deltas joined), for a caller that wants the whole answer. */
export async function collect(stream: AsyncIterable<string>): Promise<string> {
  let out = ''
  for await (const d of stream) out += d
  return out
}
