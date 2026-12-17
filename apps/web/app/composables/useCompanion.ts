import { type CompanionLine, companionLine, resolvePersona } from '@retroboard/application'
import type { AgendaState, PhaseKind } from '@retroboard/domain'

export interface CompanionMessage extends CompanionLine {
  id: number
  persona: string
}

/** A model that does not answer in this time leaves the fixed line (the bubble must not lag behind the phase). */
const MODEL_WAIT_MS = 8000

/**
 * The companion (changes local-ai-companion and funny-local-companion): a short line when the agenda moves to a phase,
 * only for the person who turned it on (off by default). Transitions only: a reload or a reconnect in the middle of a
 * phase says nothing. It never speaks over someone typing, and it sends the model nothing but the name of the phase.
 */
export function useCompanion() {
  const board = useBoardStore()
  const settings = useSettingsStore()
  const theme = useThemeStore()
  const { t, locale } = useT()
  const llm = useLlm()
  const message = ref<CompanionMessage | null>(null)
  let seq = 0

  /** undefined: no snapshot yet; null: no running phase; else the running phase. */
  const key = computed(() => {
    const snap = board.snapshot
    if (!snap) return undefined
    const a = (snap.agenda ?? null) as AgendaState | null
    const phase = a && a.current >= 0 ? a.phases[a.current] : undefined
    return phase ? `${a!.current}:${phase.id}:${phase.kind}` : null
  })

  const typing = () => !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')

  watch(key, async (now, before) => {
    if (!now || before === undefined) return
    const persona = resolvePersona(settings.s.companion, theme.themeId)
    if (!persona) return
    const kind = now.split(':')[2] as PhaseKind
    const voice = {
      system: t(`companion.${persona}.tone` as never),
      fallback: t(`companion.${persona}.line.${kind}` as never),
    }
    const lang = locale.value === 'fr' ? 'fr' : 'en'
    const wait = new Promise<CompanionLine>((resolve) =>
      setTimeout(() => resolve({ text: voice.fallback, source: 'fixed' }), MODEL_WAIT_MS),
    )
    const line = await Promise.race([
      companionLine(llm.port.value, voice, t(`agenda.phase.${kind}` as never), lang),
      wait,
    ])
    // Muted or moved on while the model was thinking: nothing to show.
    if (!resolvePersona(settings.s.companion, theme.themeId) || key.value !== now || typing()) return
    message.value = { ...line, id: ++seq, persona }
  })

  function share() {
    const m = message.value
    if (!m || !board.access.canSteer) return
    board.commands.postChat(t('companion.shared', { name: t(`companion.${m.persona}.name` as never), text: m.text }))
    message.value = null
  }
  return {
    message,
    share,
    dismiss: () => {
      message.value = null
    },
  }
}
