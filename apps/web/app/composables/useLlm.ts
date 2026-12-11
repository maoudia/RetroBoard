import { isLocalUrl, type LlmPort, LOCAL_URL_DEFAULT } from '@retroboard/application'
import { chromePromptApi } from '~/adapters/ai/chrome-prompt'
import { openAiCompatibleLocal } from '~/adapters/ai/openai-local'

/**
 * The local AI provider the person turned on (change local-ai-companion), or null: then every AI feature stays
 * hidden. Off by default; nothing is probed until a provider is chosen, except by the settings panel on request.
 */
export function useLlm() {
  const settings = useSettingsStore()
  const url = computed(() => settings.s.aiUrl.trim() || LOCAL_URL_DEFAULT)
  const port = computed<LlmPort | null>(() => {
    const p = settings.s.aiProvider
    if (p === 'chrome') return chromePromptApi()
    if (p === 'local' && isLocalUrl(url.value)) return openAiCompatibleLocal({ baseUrl: url.value })
    return null
  })
  return { port, url }
}
