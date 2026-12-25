<script setup lang="ts">
import { NOTE_COLOR_COUNT, NOTE_COLOR_EXTENDED } from '@retroboard/domain'
const { t } = useT()
const ui = useUiStore()
const board = useBoardStore()
const open = computed({
  get: () => ui.dialog === 'palette',
  set: (v) => {
    if (!v && ui.dialog === 'palette') ui.close()
  },
})
/** Colour of the note, or of the first notes of the cluster that a recolour reaches (the frozen ones keep theirs). */
const current = computed<number | null>(() => {
  const target = ui.paletteTarget
  const note =
    target?.kind === 'group'
      ? board.snapshot?.notes.find((n) => n.groupId === target.id && !n.frozen)
      : target && board.noteById(target.id)
  return note?.color ?? null
})
const group = ref<HTMLElement | null>(null)
/** Advanced mode: tints and shades of the theme colours (no free colour). Opens by itself on a note already in one. */
const advanced = ref(false)
const count = computed(() => (advanced.value ? NOTE_COLOR_EXTENDED : NOTE_COLOR_COUNT))

function pick(i: number) {
  const target = ui.paletteTarget
  if (target) board.commands[target.kind === 'note' ? 'recolorNote' : 'recolorGroup'](target.id, i)
  ui.close()
}
/** Arrow keys move through the swatches (radio group), Enter/Space picks. */
function onKey(e: KeyboardEvent, i: number) {
  const step =
    e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  const next = (i + step + count.value) % count.value
  group.value?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
}
// Mounted at the first opening (lazy): start from the current shade, and focus it once the sheet is drawn.
watch(
  open,
  (v) => {
    if (v) advanced.value = (current.value ?? 0) >= NOTE_COLOR_COUNT
  },
  { immediate: true },
)
watch(group, (el) => el?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(), { flush: 'post' })
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('note.palette')" width="420px">
    <div ref="group" class="grid" role="radiogroup" :aria-label="t('note.color')" data-testid="palette">
      <button
        v-for="i in count"
        :key="i"
        type="button"
        role="radio"
        class="sw"
        :class="{ on: current === i - 1 }"
        :aria-checked="current === i - 1"
        :tabindex="current === i - 1 || (current == null && i === 1) ? 0 : -1"
        :style="{ background: `var(--note-${i - 1})` }"
        :aria-label="t('note.colorN', { n: i })"
        :data-testid="`palette-${i - 1}`"
        @click="pick(i - 1)"
        @keydown="onKey($event, i - 1)"
      >
        <Icon v-if="current === i - 1" name="lucide:check" />
      </button>
    </div>
    <button
      class="more"
      type="button"
      :aria-pressed="advanced"
      data-testid="palette-more"
      @click="advanced = !advanced"
    >
      <Icon :name="advanced ? 'lucide:chevrons-up' : 'lucide:chevrons-down'" />
      {{ t(advanced ? 'note.palette.less' : 'note.palette.more') }}
    </button>
  </BaseDialog>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  justify-items: center;
  padding: 0.5rem 0;
}
.more {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0.5rem auto 0;
  padding: 0 1rem;
  min-height: var(--tap);
  border-radius: var(--r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-weight: var(--fw-semi);
  cursor: pointer;
}
.more:hover {
  background: var(--accent-soft);
}
.sw {
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  cursor: pointer;
  color: var(--note-ink);
  font-size: var(--fs-2xl);
  border: 3px solid transparent;
  box-shadow:
    0 0 0 1px var(--border),
    var(--shadow-1);
  transition:
    transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.2s;
}
.sw:hover {
  transform: scale(1.1);
}
.sw:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 3px;
}
.sw.on {
  border-color: var(--text);
  transform: scale(1.12);
}
@media (prefers-reduced-motion: reduce) {
  .sw,
  .sw:hover,
  .sw.on {
    transition: none;
    transform: none;
  }
}
</style>
