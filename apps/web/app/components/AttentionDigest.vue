<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { categoryInfo } from '@retroboard/application'

/** The away digest popup: a polite status with what waited while the tab was hidden; it goes away by itself after 8 s unless it is hovered or focused. */
const { t } = useT()
const digest = useAttentionDigest()
const AUTO_MS = 8_000
let handle: ReturnType<typeof setTimeout> | undefined
const arm = () => {
  clearTimeout(handle)
  handle = setTimeout(digest.dismiss, AUTO_MS)
}
const hold = () => clearTimeout(handle)

watch(
  digest.lines,
  (l) => {
    if (l.length) arm()
    else hold()
  },
  { immediate: true },
)
onBeforeUnmount(hold)
const label = (c: Parameters<typeof categoryInfo>[0]) => t(categoryInfo(c).labelKey as never)
</script>

<template>
  <div
    class="digest"
    role="status"
    aria-live="polite"
    data-testid="attention-digest"
    @pointerenter="hold"
    @focusin="hold"
    @pointerleave="arm"
    @focusout="arm"
  >
    <p><Icon name="lucide:bell-ring" aria-hidden="true" /> {{ t('attention.digest.title') }}</p>
    <ul>
      <li v-for="l in digest.lines.value" :key="l.category" :data-testid="`digest-${l.category}`">
        {{ t('attention.digest.line', { label: label(l.category), count: l.count }) }}
      </li>
    </ul>
    <Button size="sm" variant="primary" data-testid="digest-read" @click="digest.dismiss">
      <Icon name="lucide:check-check" /> {{ t('attention.digest.markRead') }}
    </Button>
  </div>
</template>

<style scoped>
.digest {
  position: fixed;
  z-index: var(--z-popup);
  left: 18px;
  bottom: 18px;
  max-width: min(24rem, calc(100vw - 36px));
  display: grid;
  gap: 0.6rem;
  padding: 0.85rem 1rem;
  border-radius: var(--r-card, 12px);
  background: var(--surface2);
  color: var(--text);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-2);
}
p {
  margin: 0;
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  font-weight: var(--fw-semi);
}
ul {
  margin: 0;
  padding-left: 1.2rem;
  display: grid;
  gap: 0.15rem;
}
.btn {
  justify-self: start;
}
</style>
