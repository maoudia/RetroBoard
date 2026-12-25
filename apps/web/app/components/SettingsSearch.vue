<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
/**
 * Search in the settings (change simple-mode-ux-pass, 3.2), advanced mode only. It filters the rows of the dialog
 * it sits in by label and hint, accents and case folded, keeps the headings of the groups that still have a row,
 * says how many rows match (polite live region), shows an empty state with a clear button, and clears on Escape.
 * The rows are read from the markup (`.grp` sections and their children): nothing is stored, nothing is sent.
 */
import { searchRows, type SearchRow } from '~/utils/settings-search'
const { t } = useT()

const query = ref('')
const host = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const count = ref(0)
/** The scrolling body of the dialog this search belongs to. */
const root = () => host.value?.closest<HTMLElement>('.dlg-body') ?? null

function apply() {
  const el = root()
  if (!el) return
  const groups = [...el.querySelectorAll<HTMLElement>('.grp')]
  const rows: SearchRow[] = []
  const nodes: HTMLElement[] = []
  groups.forEach((g, gi) => {
    for (const child of Array.from(g.children) as HTMLElement[]) {
      if (child.tagName === 'H3') continue
      rows.push({ text: child.textContent, group: gi })
      nodes.push(child)
    }
  })
  const verdict = searchRows(
    query.value,
    rows,
    groups.map((g) => g.querySelector('h3')?.textContent ?? ''),
  )
  nodes.forEach((n, i) => {
    n.toggleAttribute('data-search-hidden', !verdict.rows[i])
    // A folded disclosure that holds a match opens, so the match can be seen.
    if (query.value.trim() && verdict.rows[i])
      (n.matches('details') ? [n] : [...n.querySelectorAll('details')]).forEach((d) => {
        ;(d as HTMLDetailsElement).open = true
      })
  })
  groups.forEach((g, gi) => {
    g.toggleAttribute('data-search-hidden', query.value.trim() !== '' && !verdict.groups.includes(gi))
  })
  count.value = verdict.count
}

/** Rows come and go while the dialog is open (a mode switch, a disclosure): the verdict follows. */
let watcher: MutationObserver | null = null
onMounted(() => {
  const el = root()
  if (el) {
    watcher = new MutationObserver(() => {
      if (query.value.trim()) apply()
    })
    watcher.observe(el, { childList: true, subtree: true })
  }
})
onBeforeUnmount(() => {
  watcher?.disconnect()
  query.value = ''
  apply()
})
watch(query, () => apply())

const searching = computed(() => query.value.trim() !== '')
function clear() {
  query.value = ''
  input.value?.focus()
}
/** Escape clears a search in progress and stays in the dialog; with nothing typed it closes the dialog as usual. */
function onEscape(e: KeyboardEvent) {
  if (searching.value) {
    e.stopPropagation()
    e.preventDefault()
    clear()
  }
}
</script>

<template>
  <div ref="host" role="search" class="sset" data-testid="settings-search" @keydown.esc="onEscape">
    <label class="sset-f">
      <Icon name="lucide:search" class="sset-i" aria-hidden="true" />
      <input
        ref="input"
        v-model="query"
        type="search"
        class="field"
        :placeholder="t('search.placeholder')"
        :aria-label="t('search.label')"
        autocomplete="off"
        data-testid="settings-search-input"
      />
    </label>
    <p class="sr-only" role="status" aria-live="polite" data-testid="settings-search-count">
      {{ searching ? (count ? t('search.count', { n: count }) : t('search.none')) : '' }}
    </p>
    <p v-if="searching && !count" class="sset-none muted" data-testid="settings-search-none">
      {{ t('search.none') }}
      <Button size="sm" data-testid="settings-search-clear" @click="clear">
        <Icon name="lucide:x" /> {{ t('search.clear') }}
      </Button>
    </p>
  </div>
</template>

<style scoped>
.sset {
  display: grid;
  gap: 0.5rem;
}
.sset-f {
  position: relative;
  display: block;
}
.sset-i {
  position: absolute;
  inset-inline-start: 0.7rem;
  top: 50%;
  translate: 0 -50%;
  color: var(--muted);
  pointer-events: none;
}
.sset-f .field {
  padding-inline-start: 2.2rem;
}
.sset-none {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin: 0;
}
</style>
