<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
const { t } = useT()
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    width?: string
    closable?: boolean
    /** Many short groups: side by side where the screen is wide (packages/ui/src/windows.css). */ columns?: boolean
  }>(),
  {
    width: '520px',
    closable: true,
  },
)
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const el = ref<HTMLDialogElement | null>(null)
/** Set when the parent closed the dialog: its 'close' event must not be reported back as a user close. */
let closingFromProp = false

function sync() {
  // A page that closes takes the dialog away before its asynchronous 'close' event.
  const d = el.value
  if (!d) return
  if (props.open && !d.open) d.showModal()
  else if (!props.open && d.open) {
    closingFromProp = true
    d.close()
  }
}

/**
 * The 'close' event is dispatched asynchronously. If the parent closed then reopened the dialog
 * in between (a second confirmation right after the first), reporting it would cancel the new one.
 */
function onClose() {
  if (closingFromProp) {
    closingFromProp = false
    sync()
    return
  }
  emit('update:open', false)
}
watch(() => props.open, sync, { flush: 'post' })
onMounted(sync)
// The width is bound once mounted: a closed dialog is part of the prerendered markup, which carries no style attribute (strict CSP).
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
const widthStyle = computed(() => (mounted.value ? { style: { '--dlg-w': props.width } } : {}))

function onBackdrop(e: MouseEvent) {
  if (props.closable && e.target === el.value) el.value?.close()
}
</script>

<template>
  <dialog
    ref="el"
    class="dlg"
    :class="{ columns }"
    v-bind="widthStyle"
    :aria-label="title"
    @close="onClose"
    @cancel="
      (e) => {
        if (!closable) e.preventDefault()
      }
    "
    @click="onBackdrop"
  >
    <template v-if="open">
      <header class="dlg-head">
        <h2>{{ title }}</h2>
        <IconButton v-if="closable" size="sm" :label="t('common.close')" @click="el?.close()">
          <Icon name="lucide:x" />
        </IconButton>
      </header>
      <!-- Focusable: long content scrolls with the keyboard (axe scrollable-region-focusable). -->
      <div class="dlg-body" tabindex="0"><slot /></div>
      <footer v-if="$slots.footer" class="dlg-foot"><slot name="footer" /></footer>
    </template>
  </dialog>
</template>

<style scoped>
.dlg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.5rem clamp(1.1rem, 5vw, 1.75rem) 0.6rem;
}
.dlg-head h2 {
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
  letter-spacing: -0.025em;
}
.dlg-body {
  padding: 0.5rem clamp(1.1rem, 5vw, 1.75rem) 1.5rem;
  overflow: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}
.dlg-foot {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  padding: 0.9rem clamp(1.1rem, 5vw, 1.75rem) 1.25rem;
}
</style>
