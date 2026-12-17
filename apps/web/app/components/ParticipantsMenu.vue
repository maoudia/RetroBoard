<script setup lang="ts">
import { connectionState, nameKey, parseAppearance, seenAs } from '@retroboard/application'
import { talkClock, talkShares, type Peer } from '@retroboard/domain'
import { isSolo } from '~/utils/solo'
const { t } = useT()
const board = useBoardStore()
const live = useLiveStore()
const { push } = useToasts()
const identity = useIdentityStore()
/** My own row shows my name even when I chose to stay anonymous for the others (change hotfix-ux-wave8). */
const shown = (p: Peer) => p.name ?? (p.me && identity.name.trim() ? identity.name.trim() : null)
/** How this person chose to appear (change profile-avatars-and-team-space, 3.3); older clients send no mode: icon and name. */
const { src: picture } = useGravatar()
const seen = (p: Peer) => seenAs(parseAppearance(p.look) ?? 'icon-name', shown(p))
/** "Name only" shows no avatar; "anonymous" a neutral one; "icon only" the persona of the colour, never the initial. */
const faceName = (p: Peer) => (parseAppearance(p.look) === 'icon' ? null : shown(p))

/** Dot of each participant: direct link, through the relay, or reconnecting (change presence-status). */
const stateOf = (p: Peer) =>
  connectionState({
    me: p.me,
    conn: p.conn,
    direct: board.links?.direct ?? [],
    status: board.status,
    p2p: board.links?.p2p ?? false,
  })
/** A solo board has nobody else and no network: no connection status (change solo-board-parity). */
const solo = computed(() => isSolo(board.roomId))
const myState = computed(() =>
  connectionState({
    me: true,
    direct: board.links?.direct ?? [],
    status: board.status,
    p2p: board.links?.p2p ?? false,
  }),
)

/** Two people with the same name: a small rank tells them apart (identity-conflicts). */
const sameName = computed(() => {
  const count = new Map<string, number>()
  for (const p of board.peers) {
    const k = nameKey(p.name)
    if (k) count.set(k, (count.get(k) ?? 0) + 1)
  }
  const seen = new Map<string, number>()
  return board.peers.map((p) => {
    const k = nameKey(p.name)
    if (!k || (count.get(k) ?? 0) < 2) return 0
    seen.set(k, (seen.get(k) ?? 0) + 1)
    return seen.get(k)!
  })
})

/** Role changes need the peer's session key (encrypted boards) and the facilitator's rights. */
const manageable = (p: Peer) => board.access.canManageRoles && !p.me && !!p.key
const handOver = ref<Peer | null>(null)
const renaming = ref<Peer | null>(null)
const removing = ref<Peer | null>(null)
function rename(p: Peer, name: string) {
  if (!p.key || !board.sendRename(p.key, name)) push(t('roles.failed'), 'warn')
}

const talkOn = computed(() => (board.settings?.talkMode ?? 'off') !== 'off')
/** The speaker's ring empties with the turn budget; the balance meter (facilitators) shows each share. */
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now() + board.skew
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const turn = computed(() => (talkOn.value ? (board.snapshot?.talk.active ?? null) : null))
const ringOf = (p: Peer) => (turn.value && p.key === turn.value.speaker ? talkClock(turn.value, now.value) : undefined)
const shares = computed(() =>
  talkOn.value && board.access.canSteer && board.snapshot
    ? talkShares(board.snapshot.talk, now.value).filter((s) => s.ms > 0)
    : [],
)
/** Facilitators give the floor to anyone; a participant takes it when self start is allowed. */
function giveFloor(p: Peer) {
  const r = p.me && !board.access.canSteer ? board.commands.takeFloor() : board.commands.giveFloor(p.key!, p.name)
  if (!r.ok) push(t('roles.failed'), 'warn')
}

/** Live status of another participant: typing (in which column) or idle. Online says nothing. */
function statusLabel(p: Peer): string | null {
  if (p.me) return null
  const s = live.status(p.conn)
  if (s.status === 'typing') {
    const col = board.columns.find((c) => c.id === s.column)?.title
    return col ? t('live.typingIn', { column: col }) : t('live.typing')
  }
  return s.status === 'idle' ? t('live.idle') : null
}

function role(
  change: 'role.delegate' | 'role.revoke' | 'role.handover' | 'role.claim' | 'participant.hide' | 'participant.unhide',
  p: Peer,
) {
  if (!p.key || !board.sendRole(change, p.key)) {
    push(t('roles.failed'), 'warn')
    return
  }
  if (change === 'participant.hide') push(t('roles.hidden.newBoard'), 'warn')
}
</script>

<template>
  <Dropdown width="var(--panel-w)" fixed>
    <template #trigger="{ toggle, open }">
      <button
        class="icon-btn"
        type="button"
        :aria-expanded="open"
        aria-haspopup="dialog"
        data-testid="btn-participants"
        @click="toggle"
      >
        <Icon name="lucide:users" class="ico" /><span>{{ t('toolbar.participants') }}</span>
        <span class="badge" data-testid="peer-count">{{ board.peers.length }}</span>
      </button>
    </template>
    <div class="people" role="region" :aria-label="t('toolbar.participants')" data-testid="participants-panel">
      <span class="head muted">{{ t('participants.online') }}</span>
      <p v-if="board.roomCode" class="code muted" :title="t('share.roomCode.hint')" data-testid="peers-room-code">
        {{ t('share.roomCode') }} <strong>{{ board.roomCode }}</strong>
      </p>
      <ul class="list" data-testid="peers">
        <li v-for="(p, i) in board.peers" :key="p.key ?? i" :data-role="p.role" :data-testid="`peer-${i}`">
          <AvatarBadge
            v-if="seen(p).icon || seen(p).neutral"
            :name="faceName(p)"
            :hue="peerHue(p)"
            :neutral="seen(p).neutral"
            :persona="p.look === 'name' ? undefined : p.persona"
            :src="p.me && seen(p).icon ? picture : undefined"
            :ring="ringOf(p) && ringOf(p)!.remainingMs / turn!.budgetMs"
            :over="ringOf(p)?.overtime"
            :data-hue="peerHue(p)"
            :data-look="p.look ?? 'icon-name'"
            :data-testid="ringOf(p) ? 'speaker-ring' : undefined"
            ><ConnDot class="cd" :state="stateOf(p)"
          /></AvatarBadge>
          <ConnDot v-else class="cd-plain" :state="stateOf(p)" :data-look="p.look" />
          <span class="nm"
            ><span :class="{ 'sr-only': parseAppearance(p.look) === 'icon' && !p.me }">{{
              shown(p) ?? t('common.anonymous')
            }}</span
            ><small v-if="p.me && !p.name && shown(p)" class="st muted" data-testid="peer-hidden-self">{{
              t('participants.hiddenToOthers')
            }}</small
            ><small v-if="sameName[i]" class="st muted" :data-testid="`peer-rank-${i}`">#{{ sameName[i] }}</small
            ><small v-if="p.renamed" class="st muted" :data-testid="`peer-renamed-${i}`">{{ t('roles.renamed') }}</small
            ><small v-if="statusLabel(p)" class="st muted" :data-testid="`peer-status-${i}`">{{ statusLabel(p) }}</small
            ><small v-if="!p.me && stateOf(p) !== 'direct'" class="st muted" :data-testid="`peer-conn-${i}`">{{
              t(`presence.${stateOf(p)}`)
            }}</small></span
          >
          <span
            v-if="p.role === 'facilitator' && !board.settings?.openFacilitation"
            class="pill role"
            data-testid="badge-facilitator"
            ><Icon name="lucide:crown" /> {{ t('roles.facilitator') }}</span
          >
          <span
            v-else-if="p.role === 'co-facilitator' && !board.settings?.openFacilitation"
            class="pill role"
            data-testid="badge-co"
            ><Icon name="lucide:shield" /> {{ t('roles.co') }}</span
          >
          <span v-if="p.kind === 'agent'" class="pill" :title="t('agent.badge')" data-testid="badge-agent"
            ><Icon name="lucide:bot" /> {{ t('agent.label') }}</span
          >
          <span v-if="p.hidden" class="pill muted" data-testid="badge-hidden">{{ t('roles.hidden') }}</span>
          <span v-if="p.me" class="pill">{{ t('common.you') }}</span>
          <span
            v-if="talkOn && p.key && board.snapshot?.talk.active?.speaker === p.key"
            class="pill talking"
            data-testid="badge-speaking"
            ><Icon name="lucide:mic" /> {{ t('talk.now') }}</span
          >
          <button
            v-else-if="talkOn && p.key && (board.access.canSteer || (p.me && board.settings?.talkSelfStart))"
            class="mini-btn"
            type="button"
            :aria-label="t(p.me ? 'talk.take' : 'talk.give', { name: p.name ?? t('common.anonymous') })"
            :title="t(p.me ? 'talk.take' : 'talk.give', { name: p.name ?? t('common.anonymous') })"
            :data-testid="`talk-give-${i}`"
            @click="giveFloor(p)"
          >
            <Icon name="lucide:mic" />
          </button>
          <span v-if="manageable(p)" class="acts">
            <button
              v-if="p.role === 'participant'"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.promote', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.promote.short')"
              data-testid="role-promote"
              @click="role('role.delegate', p)"
            >
              <Icon name="lucide:shield-plus" />
            </button>
            <button
              v-if="p.role === 'co-facilitator'"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.revoke', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.revoke.short')"
              data-testid="role-revoke"
              @click="role('role.revoke', p)"
            >
              <Icon name="lucide:shield-minus" />
            </button>
            <button
              v-if="!p.hidden"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.handover', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.handover.short')"
              data-testid="role-handover"
              @click="handOver = p"
            >
              <Icon name="lucide:crown" />
            </button>
            <button
              v-if="p.role === 'participant'"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.rename', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.rename.short')"
              data-testid="role-rename"
              @click="renaming = p"
            >
              <Icon name="lucide:pencil" />
            </button>
            <button
              v-if="p.role === 'participant' && !p.hidden"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.hide', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.hide.short')"
              data-testid="role-hide"
              @click="role('participant.hide', p)"
            >
              <Icon name="lucide:eye-off" />
            </button>
            <button
              v-if="p.role === 'participant'"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.remove', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.remove.short')"
              data-testid="role-remove"
              @click="removing = p"
            >
              <Icon name="lucide:user-x" />
            </button>
            <button
              v-if="p.hidden"
              class="mini-btn"
              type="button"
              :aria-label="t('roles.unhide', { name: p.name ?? t('common.anonymous') })"
              :title="t('roles.unhide.short')"
              data-testid="role-unhide"
              @click="role('participant.unhide', p)"
            >
              <Icon name="lucide:eye" />
            </button>
          </span>
        </li>
      </ul>
      <section v-if="shares.length" class="balance" :aria-label="t('report.talk')" data-testid="talk-balance">
        <span class="head muted">{{ t('report.talk') }}</span>
        <div v-for="s in shares" :key="s.label ?? ''" class="bar">
          <span class="lbl">{{ s.label ?? t('report.anonymous') }}</span><meter :value="s.share" min="0" max="1" /><span
            class="pct mono"
            >{{ Math.round(s.share * 100) }} %</span
          >
        </div>
      </section>
      <p v-if="solo" class="note muted" role="status" data-testid="solo-presence">
        <Icon name="lucide:user-round" /> {{ t('presence.solo') }}
      </p>
      <p v-else-if="myState !== 'direct'" class="note muted" role="status" data-testid="my-conn">
        {{ t(myState === 'relay' ? 'presence.mine.relay' : 'presence.mine.reconnecting') }}
      </p>
      <div v-if="board.links && !solo" class="modes" :data-p2p="board.links.p2p" data-testid="links-state">
        <p class="mode" :class="{ on: board.links.p2p && board.links.peers > 0 }" data-mode="direct">
          <Icon name="lucide:zap" /><span>{{
            board.links.p2p && board.links.peers > 0 ? t('links.p2p', { n: board.links.peers }) : t('links.p2p.idle')
          }}</span>
        </p>
        <p class="mode" :class="{ on: !board.links.p2p }" data-mode="relay">
          <Icon name="lucide:radio-tower" /><span>{{
            board.links.p2p ? t('links.relay.idle') : t('links.relay')
          }}</span>
        </p>
      </div>
    </div>
  </Dropdown>
  <RenameDialog
    :open="renaming !== null"
    :name="renaming?.name ?? null"
    @update:open="
      (v: boolean) => {
        if (!v) renaming = null
      }
    "
    @save="(n: string) => renaming && rename(renaming, n)"
  />
  <RemoveDialog :peer="removing" @close="removing = null" />
  <ConfirmDialog
    :open="handOver !== null"
    confirm-icon="lucide:arrow-right-left"
    :title="t('roles.handover.title')"
    :confirm-label="t('roles.handover.ok')"
    :message="t('roles.handover.msg', { name: handOver?.name ?? t('common.anonymous') })"
    @update:open="
      (v: boolean) => {
        if (!v) handOver = null
      }
    "
    @confirm="
      handOver && role('role.handover', handOver)
      handOver = null
    "
  />
</template>

<style scoped>
.head {
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.3rem 0.5rem;
}
.code {
  margin: 0 0.5rem 0.35rem;
  font-size: var(--fs-xs);
}
.people {
  padding: var(--panel-pad);
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--row-gap);
}
li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.5rem;
  border-radius: var(--r-sm);
  flex-wrap: wrap;
}
.cd-plain {
  flex: none;
}
.cd {
  position: absolute;
  right: -3px;
  bottom: -3px;
  background-clip: padding-box;
  outline: 2px solid var(--surface);
}
.nm {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st {
  display: block;
  font-size: var(--fs-xs);
}
.talking {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--text);
}
.role {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.acts {
  display: inline-flex;
  gap: 2px;
}
.note {
  margin: 0.4rem 0.5rem 0;
  font-size: var(--fs-xs);
}
.modes {
  display: grid;
  gap: 2px;
  margin: 0.5rem 0.5rem 0;
}
.mode {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  margin: 0;
  padding: 0.3rem 0.45rem;
  border-radius: var(--r-sm);
  font-size: var(--fs-xs);
  color: var(--muted);
}
.mode :deep(svg) {
  flex: none;
  margin-top: 0.1rem;
}
.mode.on {
  color: var(--text);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  font-weight: 600;
}
.balance {
  margin-top: 0.4rem;
}
.bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.1rem 0.5rem;
  font-size: var(--fs-xs);
}
.bar .lbl {
  flex: 0 0 30%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bar meter {
  flex: 1;
  min-width: 0;
}
.pct {
  flex: none;
}
</style>
