<script setup lang="ts">
/**
 * The escape hatch between simple and advanced (change simple-mode-ux-pass, 5.1): one button at the end of a
 * surface. "Show all options" in simple, "Back to simple" in advanced. The switch happens in place: the dialog
 * stays open with its scroll and values (hidden is never reset), focus moves to the first group that appeared,
 * a polite announcement says how many options were added, and the choice is the remembered `uiMode`.
 */
import { SETTINGS_CATALOGUE, type SettingsSurface } from '~/utils/settings-catalogue'
const props = defineProps<{ surface: SettingsSurface }>()
const { t } = useT()
const settings = useSettingsStore()
const advanced = computed(() => settings.s.uiMode === 'advanced')
/** How many controls advanced adds on this surface (the catalogue is the one list). */
const added = computed(() => SETTINGS_CATALOGUE.filter((e) => e.surface === props.surface && !e.simple).length)
const host = ref<HTMLElement | null>(null)
const said = ref('')

/** The nearest ancestor that scrolls (the dialog body, else the page). */
function scroller(el: HTMLElement): Element {
  for (let p = el.parentElement; p; p = p.parentElement)
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p
  return document.documentElement
}

/** First group that appeared: its heading takes focus (or the first control of an added row), without scrolling the dialog. */
function focusFirstAdded() {
  const first = host.value?.closest('.dlg-body, main, body')?.querySelector<HTMLElement>('[data-advanced]')
  const target =
    first?.querySelector<HTMLElement>('h3') ?? first?.querySelector<HTMLElement>('input, button, select') ?? first
  if (target) {
    if (!target.matches('input, button, select, a[href]')) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
  }
}

async function toggle() {
  const on = !advanced.value
  // Keep the button where it is on screen while groups appear above it: browsers differ on native scroll anchoring.
  const el = host.value!
  const top = el.getBoundingClientRect().top
  settings.patch({ uiMode: on ? 'advanced' : 'simple' })
  said.value = on ? t('mode.escape.added', { n: added.value }) : t('mode.escape.removed')
  await nextTick()
  scroller(el).scrollTop += el.getBoundingClientRect().top - top
  if (!on) return
  focusFirstAdded()
}
</script>

<template>
  <div ref="host" class="mesc" data-testid="mode-escape">
    <button
      v-if="!advanced"
      type="button"
      class="btn btn-sm"
      aria-describedby="mode-escape-hint"
      data-testid="mode-advanced"
      @click="toggle"
    >
      <Icon name="lucide:sliders-horizontal" /> {{ t('mode.escape.show') }}
    </button>
    <button v-else type="button" class="btn btn-sm" data-testid="mode-simple" @click="toggle">
      <Icon name="lucide:sparkles" /> {{ t('mode.escape.back') }}
    </button>
    <small v-if="!advanced" id="mode-escape-hint" class="muted">{{ t('mode.moreOptions') }}</small>
    <p class="sr-only" role="status" aria-live="polite" data-testid="mode-escape-live">{{ said }}</p>
  </div>
</template>

<style scoped>
.mesc {
  width: fit-content;
  max-width: 100%;
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.8rem;
  justify-content: center;
  margin-block: var(--sp-2);
}
.mesc .btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
</style>
