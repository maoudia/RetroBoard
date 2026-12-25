<script setup lang="ts">
import { votingState } from '@retroboard/application'
import type { VotableKind } from '@retroboard/domain'
import { errorLabel } from '~/utils/labels'
const { t } = useT()

/**
 * Dot-vote control for a note or a cluster.
 * One vote per item: a toggle. Several: "+" adds, "-" takes one back, dots show my votes.
 */
const props = defineProps<{
  kind: VotableKind
  id: string
  votes: number | null
  myVotes: number
  label: string
  ups?: number | null
  downs?: number | null
  myChoice?: 'up' | 'down' | null
}>()
const board = useBoardStore()
const { push } = useToasts()
const bumped = ref(false)
const plus = ref(0)

const gate = computed(() => board.availability('vote.add'))
/** Voting is open outside the Vote phase because a facilitator opened it; only a facilitator may take it back. */
const overridden = computed(
  () => board.access.canSteer && !!board.snapshot && votingState(board.snapshot) === 'overridden',
)
const perItem = computed(() => board.settings?.maxVotesPerItem ?? 1)
const closed = computed(() => board.settings?.votingClosed ?? false)
const single = computed(() => perItem.value <= 1)
const canAdd = computed(() => !board.locked && !closed.value && board.votesLeft > 0 && props.myVotes < perItem.value)
const voted = computed(() => props.myVotes > 0)
/** Up and down style (change up-down-votes): two buttons, my choice pressed, one choice per idea, no budget. */
const updown = computed(() => board.settings?.voteStyle === 'updown')
function choose(c: 'up' | 'down') {
  if (closed.value) return report({ ok: false, error: 'voting-closed' })
  report(board.commands.setChoice(props.kind, props.id, props.myChoice === c ? null : c))
}
const countLabel = computed(() => (props.votes !== null ? ` ${props.votes}` : ''))

function report(r: { ok: boolean; error?: string }) {
  if (!r.ok && r.error && r.error !== 'offline') push(errorLabel(r.error as never), 'warn')
}
function add() {
  report(board.commands.addVote(props.kind, props.id))
}
function remove() {
  report(board.commands.removeVote(props.kind, props.id))
}
function main() {
  if (single.value && voted.value) remove()
  else add()
}

let plusTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.votes,
  (n, o) => {
    if (n === null || o === null || n === o) return
    bumped.value = false
    nextTick(() => {
      bumped.value = true
      if (n > o) plus.value++
    })
    // Under reduced motion the floating +1 is hidden, so animationend never fires: clear it on a timer too.
    clearTimeout(plusTimer)
    plusTimer = setTimeout(() => {
      plus.value = 0
    }, 1000)
  },
)
onBeforeUnmount(() => clearTimeout(plusTimer))
</script>

<template>
  <!-- Closed by the phase: the same greyed look as a closed composer, with the reason for assistive technologies. -->
  <span v-if="gate.closedBy" class="vc">
    <button
      class="vote off gated"
      type="button"
      disabled
      aria-disabled="true"
      :aria-label="`${t('gated.vote.closed', { phase: t(`agenda.phase.${gate.closedBy}`) })} - ${label}`"
      :title="t('gated.vote.closed', { phase: t(`agenda.phase.${gate.closedBy}`) })"
      :data-testid="`gated-vote-${id}`"
    >
      <span class="thumb"><Icon name="lucide:lock" /></span>
    </button>
    <!-- Same locked state for every role (solo included); a facilitator may open voting now instead of waiting for the phase (#231). -->
    <button
      v-if="gate.canOverride"
      class="vote lock-btn"
      type="button"
      :aria-label="`${t('votebar.openNow')} - ${label}`"
      :title="t('vote.openNow.hint')"
      :data-testid="`open-voting-${id}`"
      @click="board.commands.openVotingNow(true)"
    >
      <Icon name="lucide:lock-open" />
    </button>
  </span>
  <span
    v-else-if="board.allowed('vote.add') && updown"
    class="vc ud"
    role="group"
    :aria-label="t('vote.group', { label })"
    :data-testid="`votes-${id}`"
  >
    <button
      v-for="c in ['up', 'down'] as const"
      :key="c"
      class="vote"
      type="button"
      :aria-pressed="myChoice === c"
      :aria-label="`${t(myChoice === c ? `note.${c}.on` : `note.${c}`)}${c === 'up' && ups != null ? ` ${ups}` : ''}${c === 'down' && downs != null ? ` ${downs}` : ''} - ${label}`"
      :class="{ voted: myChoice === c, off: closed }"
      :data-testid="`${c}-${id}`"
      @click="choose(c)"
    >
      <span class="thumb"><Icon :name="c === 'up' ? 'lucide:thumbs-up' : 'lucide:thumbs-down'" /></span>
      <span v-if="(c === 'up' ? ups : downs) != null" class="n mono">{{ c === 'up' ? ups : downs }}</span>
    </button>
    <span
      v-if="votes !== null"
      class="score mono"
      :title="t('vote.score', { n: votes })"
      :data-testid="`score-${id}`"
      >{{ votes > 0 ? `+${votes}` : votes }}</span
    >
  </span>
  <span v-else-if="board.allowed('vote.add')" class="vc" :data-testid="`votes-${id}`">
    <!-- Voting is open only because a facilitator opened it now: the same lock closes it again (participants see nothing). -->
    <button
      v-if="overridden"
      class="vote lock-btn"
      type="button"
      :aria-label="`${t('votebar.closeAction')} - ${label}`"
      :title="t('vote.closeNow.hint')"
      :data-testid="`close-voting-${id}`"
      @click="board.commands.openVotingNow(false)"
    >
      <Icon name="lucide:lock-open" />
    </button>
    <button
      v-if="!single && voted && !closed"
      class="vote undo"
      type="button"
      :aria-label="t('vote.undo', { label })"
      :data-testid="`unvote-${id}`"
      @click="remove"
    >
      <Icon name="lucide:minus" />
    </button>
    <button
      class="vote"
      type="button"
      :aria-pressed="single ? voted : undefined"
      :aria-label="`${single && voted ? t('note.unvote') : t('note.vote')}${countLabel} - ${label}`"
      :class="{ voted, off: closed || (!canAdd && !(single && voted)) }"
      :data-testid="`vote-${id}`"
      @click="closed ? report({ ok: false, error: 'voting-closed' }) : main()"
    >
      <span class="thumb" :class="{ 'vote-bump': bumped }" @animationend="bumped = false"
        ><Icon :name="single || !voted ? 'lucide:thumbs-up' : 'lucide:plus'"
      /></span>
      <span v-if="votes !== null" class="n mono" :class="{ 'vote-bump': bumped }">{{ votes }}</span>
      <span v-for="k in plus" :key="k" class="plus" aria-hidden="true" @animationend="plus = 0">+1</span>
    </button>
    <span
      v-if="!single && myVotes > 0"
      class="mine"
      :data-testid="`my-votes-${id}`"
      :aria-label="t('vote.mine', { n: myVotes })"
    >
      <i v-for="k in myVotes" :key="k" />
    </span>
  </span>
</template>

<style scoped>
.vc {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
  max-width: 100%;
}
.vote {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 32px;
  padding: 0.2rem 0.55rem;
  border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
  border-radius: var(--r-pill);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: var(--fw-bold);
  cursor: pointer;
}
.vote.voted {
  background: var(--note-ink, currentColor);
  color: var(--c, #fff);
  border-color: var(--note-ink, currentColor);
}
.vote.off {
  opacity: 0.55;
  cursor: not-allowed;
}
.vote.gated {
  background: var(--gated-bg);
  color: var(--text);
  border-style: dashed;
} /* the note ink is dark on every note: on a dark surface the lock would vanish */
.vote.lock-btn {
  justify-content: center;
  min-width: 32px;
  padding: 0.2rem 0.45rem;
}
@media (pointer: coarse) {
  .vote.lock-btn {
    min-width: var(--tap);
    min-height: var(--tap);
  }
} /* touch target */
.vote.undo {
  padding: 0.2rem 0.4rem;
}
.score {
  font-weight: 800;
  padding: 0 0.2rem;
}
.mine {
  display: inline-flex;
  gap: 3px;
}
.mine i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.plus {
  position: absolute;
  right: -4px;
  top: -14px;
  font-size: var(--fs-xs);
  font-weight: 800;
  animation: rise 0.8s ease-out forwards;
  pointer-events: none;
}
@keyframes rise {
  to {
    transform: translateY(-14px);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .plus {
    display: none;
  }
}
</style>
