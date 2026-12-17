<script setup lang="ts">
import { dndActive } from '@retroboard/application'

/** A visible state in the toolbar (change attention-and-notifications): a bell with a slash while do not disturb is on or this board is muted. */
const { t } = useT()
const settings = useSettingsStore()
const board = useBoardStore()
const perBoard = useBoardAttentionStore()
const ui = useUiStore()

const now = ref(Date.now())
let handle: ReturnType<typeof setTimeout> | undefined
// One timeout, only while a timed do-not-disturb runs: it ends the indicator on time without polling.
watch(
  () => settings.s.attnDndUntil,
  (until) => {
    clearTimeout(handle)
    now.value = Date.now()
    if (until > now.value)
      handle = setTimeout(
        () => {
          now.value = Date.now()
        },
        until - now.value + 50,
      )
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(handle))

const dnd = computed(() => dndActive(settings.s.attnDndUntil, now.value))
const muted = computed(() => !!perBoard.of(board.roomId)?.muted)
const label = computed(() => (dnd.value ? t('attention.dnd.on') : t('attention.board.muted')))
</script>

<template>
  <button
    v-if="dnd || muted"
    class="icon-btn dnd"
    type="button"
    :aria-label="label"
    :title="label"
    data-testid="btn-dnd"
    @click="ui.open('profile')"
  >
    <Icon name="lucide:bell-off" class="ico" />
  </button>
</template>
