<script setup lang="ts">
import { upgradedRing } from '@retroboard/domain'
import { randomId } from '~/utils/storage'

/**
 * Upgrade an old board to post-quantum (change post-quantum-encryption, group 5): a move to a `q` link with a 256-bit key. The facilitator
 * decides, sees how many people here now will follow, and nothing is ever moved or rewritten without this dialog.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const board = useBoardStore()
const { push } = useToasts()
const { move } = useFreshLinkMove()

/** People present who announced a hybrid key and will be sent the new link; null while asking. */
const reach = ref<number | null>(null)
const busy = ref(false)
watch(
  open,
  async (shown) => {
    if (!shown) return
    reach.value = null
    busy.value = false
    reach.value = await board.beginUpgrade()
  },
  { immediate: true },
)

async function upgrade() {
  if (busy.value) return
  busy.value = true
  if (await move((current) => upgradedRing(current, { roomId: randomId(16), roomKey: randomId(32) }), null))
    open.value = false
  else push(t('upgrade.failed'), 'warn')
  busy.value = false
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="t('upgrade.title')"
    width="480px"
    @update:open="
      (v: boolean) => {
        if (!v && !busy) open = false
      }
    "
  >
    <div class="body" data-testid="upgrade-dialog">
      <p class="muted">{{ t('upgrade.intro') }}</p>
      <p class="muted" data-testid="upgrade-reach" aria-live="polite">
        {{
          reach === null
            ? t('upgrade.checking')
            : reach > 0
              ? t('upgrade.reach', { n: reach })
              : t('upgrade.reach.none')
        }}
      </p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" type="button" :disabled="busy" @click="open = false">
        <Icon name="lucide:x" /> {{ t('common.cancel') }}
      </button>
      <button
        class="btn btn-primary"
        type="button"
        :disabled="busy || reach === null"
        data-testid="upgrade-confirm"
        @click="upgrade"
      >
        <Icon :name="busy ? 'lucide:loader' : 'lucide:atom'" /> {{ busy ? t('remove.moving') : t('upgrade.confirm') }}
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
