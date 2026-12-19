<script setup lang="ts">
// The board's side of "Send estimates to the retro" (change poker-in-retroboard, task 7.3): the estimates a room left on this device are written
// into the board's estimates (the badges of the notes) once the board is open, on arrival or when a nudge says so. Renders nothing.
import { matchEstimates } from '@retroboard/application'
import { createLocalSealer } from '~/adapters/device-key'
import { createSealedStorage } from '~/adapters/sealed-storage'
import { BACK_CHANNEL, hasEstimates, takeEstimates } from '~/poker/to-retro'
import { pt } from '~/poker/strings'

const board = useBoardStore()
const estimation = useEstimationStore()
const ui = useUiStore()
const { push } = useToasts()
const sealed = createSealedStorage(typeof indexedDB === 'undefined' ? null : createLocalSealer(), localStorage)
let applying = false
let told = false

async function apply() {
  const id = board.roomId
  // A device that holds the facilitator secret is a facilitator only once its signing key is known: wait for it before judging.
  if (applying || !id || !board.ready || !board.snapshot || !board.ledger) return
  if (estimation.keyed && estimation.signer === null) return
  applying = true
  try {
    // The estimates of a board only exist while its estimation phase runs: until then they wait on this device, and the person is told once.
    if (!estimation.running) {
      if (!told && (await hasEstimates(sealed, id))) {
        told = true
        push(pt('poker.back.wait'), 'info', 10_000)
      }
      return
    }
    const waiting = await takeEstimates(sealed, id)
    if (!waiting.length) return
    if (!estimation.facilitator) {
      // A board this person cannot write: say so, and offer the file so nothing is lost.
      push(pt('poker.back.refused'), 'warn', 15_000, {
        label: pt('poker.back.export'),
        run: () => ui.openExport('files'),
        testid: 'poker-back-export',
      })
      return
    }
    const pairs = matchEstimates(board.snapshot.notes, waiting)
    estimation.writeEstimates(pairs)
    push(pt('poker.back.done', { n: pairs.length, total: waiting.length }), 'info', 6000)
  } finally {
    applying = false
  }
}

let channel: BroadcastChannel | undefined
onMounted(() => {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BACK_CHANNEL)
    channel.onmessage = (e: MessageEvent<string>) => {
      if (e.data === board.roomId) void apply()
    }
  }
})
onBeforeUnmount(() => channel?.close())
watch(
  () => [board.ready, board.ledger, board.snapshot, estimation.signer, estimation.running] as const,
  () => void apply(),
  { immediate: true },
)
</script>

<template>
  <span hidden />
</template>
