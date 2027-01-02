<script setup lang="ts">
import { LOCALES } from '~/i18n'
import { FLAGS } from '~/utils/flags'

/** A page that is not the landing page names the colours of the pill (its inks come from the page's own tokens) and the prefix of the test ids. */
defineProps<{
  testPrefix?: string
  /** The whole names, in the settings of the page. */ named?: boolean
}>()
const { t, locale } = useT()
const settings = useSettingsStore()
function pick(id: 'fr' | 'en') {
  settings.patch({ locale: id })
}
</script>

<template>
  <span class="loc" role="group" :aria-label="t('profile.language')">
    <button
      v-for="l in LOCALES"
      :key="l.id"
      type="button"
      :class="{ on: locale === l.id }"
      :aria-pressed="locale === l.id"
      :lang="l.id"
      :title="l.label"
      :data-testid="`${testPrefix ?? ''}lang-${l.id}`"
      @click="pick(l.id)"
    >
      <Icon :name="FLAGS[l.id]" class="flag" aria-hidden="true" /><span class="code">{{
        named ? l.label : l.id.toUpperCase()
      }}</span>
    </button>
  </span>
</template>

<style scoped>
.loc {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--r-pill);
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.loc button {
  min-block-size: var(--tap-min, 24px);
  padding: 0.22rem 0.6rem;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--loc-ink, var(--muted));
  font: inherit;
  font-size: var(--fs-xs);
  font-weight: var(--fw-semi);
  letter-spacing: 0.02em;
  cursor: pointer;
  transition:
    background 0.2s,
    color 0.2s;
}
.loc button:hover {
  color: var(--loc-ink-on, var(--text));
}
.loc button.on {
  background: var(--loc-on, var(--surface));
  color: var(--loc-ink-on, var(--text));
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.15);
}
</style>
