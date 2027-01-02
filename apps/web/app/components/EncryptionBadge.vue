<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import { POST_QUANTUM_SHIPPED } from '@retroboard/crypto'
import { inviteFromHash } from '~/utils/invite'
import { fullHash } from '~/utils/role-link'
const { t, locale } = useT()
const securityHref = computed(() => (locale.value === 'en' ? '/en/security' : '/security'))

/**
 * Encryption state as an icon instead of a sentence (change feedback-wave-4): a shield when the board is end-to-end
 * encrypted, an open shield when it is not. Hover or focus shows a short tooltip, a tap opens the explanation.
 */
const route = useRoute()
const invite = computed(() => (import.meta.client ? inviteFromHash(fullHash(route.hash)) : null))
const encrypted = computed(() => invite.value?.kind === 'encrypted')
const passcode = computed(() => invite.value?.kind === 'encrypted' && !!invite.value.ring.passcode)
/** A `q=` link is a post-quantum board; only the link syntax says so, and a board of an older syntax never shows this state. */
const pq = computed(() => POST_QUANTUM_SHIPPED && invite.value?.kind === 'encrypted' && invite.value.ring.pq === true)
const state = computed<'pq' | 'locked' | 'link' | 'open'>(() =>
  !encrypted.value ? 'open' : pq.value ? 'pq' : passcode.value ? 'locked' : 'link',
)
const icon = computed(
  () =>
    ({ pq: 'lucide:atom', locked: 'lucide:shield-check', link: 'lucide:shield', open: 'lucide:shield-off' })[
      state.value
    ],
)
/** The profile the genesis of the board declared (task 2.6): the explanation claims post-quantum signatures only as far as the board says so. */
const board = useBoardStore()
const signedKey = computed(() =>
  board.snapshot?.floor === 3
    ? 'crypto.pq.eventsSigned'
    : board.snapshot?.floor === 2
      ? 'crypto.pq.hybridSigned'
      : 'crypto.pq.classicSigned',
)
/** Only a facilitator of a board of an earlier version is offered the upgrade; participants see the state and nothing to press. */
const upgradable = computed(
  () =>
    POST_QUANTUM_SHIPPED &&
    invite.value?.kind === 'encrypted' &&
    !invite.value.ring.pq &&
    invite.value.ring.facilitatorSecret !== undefined,
)
const upgrading = ref(false)
const long = computed(
  () =>
    t(`crypto.${state.value}.long`) +
    (state.value === 'pq' ? t(signedKey.value) + (passcode.value ? t('crypto.pq.passcode') : '') : ''),
)
</script>

<template>
  <Dropdown align="start" width="280px">
    <template #trigger="{ toggle, open }">
      <IconButton
        size="sm"
        class="shield"
        :data-state="state"
        aria-haspopup="true"
        :aria-expanded="open"
        :label="t(`crypto.${state}.short`)"
        data-testid="encryption-badge"
        @click="toggle"
      >
        <Icon :name="icon" />
      </IconButton>
    </template>
    <p class="expl" data-testid="encryption-explain">
      <strong>{{ t(`crypto.${state}.short`) }}</strong><span>{{ long }}</span
      ><a v-if="state === 'pq'" :href="securityHref" data-testid="encryption-security-link">{{
        t('landing.pq.more')
      }}</a>
    </p>
    <p v-if="upgradable" class="expl upgrade">
      <span>{{ t('upgrade.hint') }}</span><Button size="sm" data-testid="encryption-upgrade" @click="upgrading = true">
        <Icon name="lucide:atom" /> {{ t('upgrade.button') }}
      </Button>
    </p>
  </Dropdown>
  <LazyUpgradeDialog v-if="upgrading" v-model:open="upgrading" />
</template>

<style scoped>
.shield[data-state='locked'],
.shield[data-state='pq'] {
  color: var(--success);
}
.shield[data-state='link'] {
  color: var(--text);
}
.shield[data-state='open'] {
  color: var(--danger);
}
.expl {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  font-size: var(--fs-sm);
  line-height: 1.4;
}
.expl strong {
  font-size: var(--fs-md);
}
</style>
