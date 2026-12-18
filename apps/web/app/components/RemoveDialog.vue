<script setup lang="ts">
import { movedRing, type Peer } from '@retroboard/domain'
import { randomId } from '~/utils/storage'
const { t } = useT()
const props = defineProps<{ peer: Peer | null }>()
const emit = defineEmits<{ close: [] }>()
const board = useBoardStore()
const roles = useRoomBoard()
/** A poker room removes a person without moving the team to a fresh link (the move is the board's). */
const inRoom = computed(() => roomTools.value !== null)
const { move } = useFreshLinkMove()
const { push } = useToasts()

const who = computed(() => props.peer?.name ?? t('common.anonymous'))
/** People present now who would be sent the new link: frozen when the dialog opens, so someone who connects later is not. */
const reach = ref(0)
const busy = ref(false)
watch(
  () => props.peer,
  (p) => {
    busy.value = false
    reach.value = p?.key ? board.beginMove(p.key) : 0
  },
  { immediate: true },
)

function removeOnly() {
  if (!props.peer?.key || !roles.sendRole('participant.remove', props.peer.key)) push(t('roles.failed'), 'warn')
  emit('close')
}

/** Removes, then moves the team: what belongs to this board on this device follows before the old room closes. */
async function removeAndMove() {
  const key = props.peer?.key
  if (!key || busy.value) return
  busy.value = true
  const moved = await move(
    (current) => movedRing(current, { roomId: randomId(16), roomKey: randomId(current.pq ? 32 : 16) }),
    key,
    () => board.sendRole('participant.remove', key),
  )
  if (moved) emit('close')
  else push(t('remove.failed'), 'warn')
  busy.value = false
}
</script>

<template>
  <BaseDialog
    :open="peer !== null"
    :title="t('remove.title', { name: who })"
    width="480px"
    @update:open="
      (v: boolean) => {
        if (!v && !busy) emit('close')
      }
    "
  >
    <div class="body" data-testid="remove-dialog">
      <p class="muted">{{ t('remove.intro', { name: who }) }}</p>
      <p v-if="!inRoom" class="muted" data-testid="remove-reach">
        {{ reach > 0 ? t('remove.move.count', { n: reach }) : t('remove.move.none') }}
      </p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" type="button" :disabled="busy" @click="emit('close')">
        <Icon name="lucide:x" /> {{ t('common.cancel') }}
      </button>
      <button class="btn" type="button" :disabled="busy" data-testid="remove-only" @click="removeOnly">
        <Icon name="lucide:user-x" /> {{ t('remove.only') }}
      </button>
      <button
        v-if="!inRoom"
        class="btn btn-primary"
        type="button"
        :disabled="busy"
        data-testid="remove-move"
        @click="removeAndMove"
      >
        <Icon :name="busy ? 'lucide:loader' : 'lucide:route'" /> {{ busy ? t('remove.moving') : t('remove.move') }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.body {
  display: grid;
  gap: 0.6rem;
}
</style>
