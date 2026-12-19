<script setup lang="ts">
// "Send estimates to the retro" (change poker-in-retroboard, task 7.3): the estimates the moderator kept go to a board of the library through a sealed
// hand-off on this device; the board page writes them into its estimates when it opens (or at once if it is open). Nothing goes through a server.
import type { RoomEstimate } from '@retroboard/application'
import { createLocalSealer } from '~/adapters/device-key'
import { createSealedStorage } from '~/adapters/sealed-storage'
import { BACK_CHANNEL, leaveEstimates } from '~/poker/to-retro'
import { pt } from '~/poker/strings'

const props = defineProps<{ open: boolean; estimates: readonly RoomEstimate[] }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const library = useLibraryStore()
const boards = computed(() => library.entries.filter((e) => !e.kind && !e.archived))
const boardId = ref('')
const sent = ref(false)
const entry = computed(() => boards.value.find((e) => e.boardId === boardId.value))
const sealed = createSealedStorage(typeof indexedDB === 'undefined' ? null : createLocalSealer(), localStorage)

watch(
  () => props.open,
  (on) => {
    if (on) sent.value = false
  },
)

async function send() {
  if (!entry.value) return
  await leaveEstimates(sealed, entry.value.boardId, props.estimates, (id) => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(BACK_CHANNEL)
    channel.postMessage(id)
    channel.close()
  })
  sent.value = true
}
/** The retro opens in its own tab (the room stays open), and applies the estimates on arrival. */
function back() {
  if (entry.value) window.open(`/boards${entry.value.fragment}`, '_blank', 'noopener')
}
</script>

<template>
  <BaseDialog
    data-testid="poker-back-sheet"
    :open="open"
    :title="pt('poker.back.title')"
    width="480px"
    @update:open="emit('update:open', $event)"
  >
    <p class="muted">{{ pt('poker.back.lead', { n: estimates.length }) }}</p>
    <p v-if="!boards.length" class="muted" data-testid="poker-back-none">{{ pt('poker.back.none') }}</p>
    <template v-else>
      <label for="poker-back-board">{{ pt('poker.retro.pick') }}</label>
      <select
        id="poker-back-board"
        v-model="boardId"
        class="field"
        data-testid="poker-back-board"
        @change="sent = false"
      >
        <option value="" disabled>-</option>
        <option v-for="b in boards" :key="b.boardId" :value="b.boardId">{{ b.title }}</option>
      </select>
      <p v-if="sent" class="muted" role="status" data-testid="poker-back-sent">{{ pt('poker.back.sent') }}</p>
      <div class="row">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!entry || sent"
          data-testid="poker-back-send"
          @click="send"
        >
          <Icon name="lucide:send" /> {{ pt('poker.back.send') }}
        </button>
        <button type="button" class="btn" :disabled="!entry" data-testid="poker-back-open" @click="back">
          <Icon name="lucide:external-link" /> {{ pt('poker.back.open') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}
</style>
