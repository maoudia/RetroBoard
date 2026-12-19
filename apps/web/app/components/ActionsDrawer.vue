<script setup lang="ts">
import {
  retroStatsOf,
  type SmartSuggestion,
  smartActionWithAi,
  VOTED_SORTS,
  type VotedIdea,
  type VotedSort,
  votedIdeas,
} from '@retroboard/application'
import { type ActionItem, type ActionStatus, isOpenAction, LIMITS } from '@retroboard/domain'
const { t } = useT()

const ui = useUiStore()
const board = useBoardStore()
const identity = useIdentityStore()
const team = useTeamStore()
const { push } = useToasts()
const jumper = useJumpToSource()
const entry = useEstimateEntry()
/** The idea an action came from, when it is still on the board: estimates sit on ideas. */
const sourceIdea = (a: { sourceNote?: string | null }) => (a.sourceNote ? board.noteById(a.sourceNote) : undefined)
const settings = useSettingsStore()
const ideas = computed(() =>
  board.snapshot
    ? votedIdeas(
        board.snapshot,
        settings.s.votedSort,
        board.columns.map((c) => c.id),
      )
    : null,
)
const TOP = 8
const showAll = ref(false)
const shownIdeas = computed(() => (showAll.value ? (ideas.value ?? []) : (ideas.value ?? []).slice(0, TOP)))
const columnTitle = (id: string) => board.columns.find((c) => c.id === id)?.title ?? ''
const SORT_LABEL: Record<VotedSort, string> = {
  votes: 'votedIdeas.sort.votes',
  column: 'votedIdeas.sort.column',
  newest: 'votedIdeas.sort.newest',
  author: 'votedIdeas.sort.author',
}
function fromIdea(idea: VotedIdea) {
  text.value = idea.title.slice(0, LIMITS.actionText)
  owner.value = idea.author ?? ''
  source.value = { sourceId: idea.id, text: idea.title }
  void nextTick(() => document.querySelector<HTMLInputElement>('[data-testid="action-text"]')?.focus())
}
const open = computed({
  get: () => ui.dialog === 'actions',
  set: (v) => {
    if (!v && ui.dialog === 'actions') ui.close()
  },
})
const text = ref('')
const owner = ref('')
const due = ref('')
/** Note or group the next action comes from (set by the note and group menus). */
const source = ref<{ sourceId: string; text: string } | null>(null)
watch(
  open,
  (v) => {
    if (!v) {
      ui.focusSource = null
      return
    }
    const from = ui.actionFrom
    if (from) {
      text.value = from.text.slice(0, LIMITS.actionText)
      owner.value = from.owner
      source.value = { sourceId: from.sourceId, text: from.text }
      ui.actionFrom = null
      return
    }
    if (!owner.value) owner.value = identity.name
  },
  { immediate: true, flush: 'post' },
)

const gate = computed(() => board.availability('action.add'))
const STATUSES: ActionStatus[] = ['todo', 'doing', 'done', 'blocked', 'dropped']
const workflow = computed(() => board.settings?.actionMode === 'workflow')
const carried = computed(() => board.actions.filter((a) => a.carriedFrom !== null))
const fresh = computed(() => board.actions.filter((a) => a.carriedFrom === null))

const area = ref<HTMLTextAreaElement | null>(null)
/** Grows with the content up to a cap, then scrolls. */
function grow() {
  const el = area.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 240)}px`
}
watch(text, () => nextTick(grow))
function add() {
  if (!text.value.trim() || !gate.value.allowed) return
  board.commands.addAction(text.value, owner.value, due.value || undefined, source.value?.sourceId)
  team.rememberOwner(owner.value)
  text.value = ''
  due.value = ''
  source.value = null
}
// The celebration is driven by the board state, not by this click (change done-celebration): see useDoneCelebration.
function toggle(a: ActionItem, done: boolean) {
  board.commands.setActionDone(a.id, done)
}
function setStatus(a: ActionItem, status: ActionStatus) {
  board.commands.setActionStatus(a.id, status)
}
function saveForNextTime() {
  team.saveActions(
    board.roomId ?? '',
    board.settings?.title ?? '',
    board.actions,
    board.snapshot ? retroStatsOf(board.snapshot) : undefined,
  )
  push(t('actions.saved', { n: board.actions.filter(isOpenAction).length }), 'ok')
}
const clip = (s: string) => (s.length > 60 ? `${s.slice(0, 60)}...` : s)
/** SMART rewording by the local AI provider: a suggestion that fills the form on request, nothing is added until the person adds it (change local-ai-companion). */
const llm = useLlm()
const { locale } = useT()
const smart = ref<SmartSuggestion | null>(null)
const smartBusy = ref(false)
const smartFailed = ref(false)
async function askSmart() {
  if (!llm.port.value || !text.value.trim()) return
  smartBusy.value = true
  smartFailed.value = false
  smart.value = await smartActionWithAi(
    llm.port.value,
    text.value,
    new Date().toISOString().slice(0, 10),
    locale.value === 'fr' ? 'fr' : 'en',
  )
  smartFailed.value = !smart.value
  smartBusy.value = false
}
function useSmart() {
  if (!smart.value) return
  text.value = smart.value.text.slice(0, LIMITS.actionText)
  if (smart.value.owner) owner.value = smart.value.owner
  if (smart.value.due) due.value = smart.value.due
  smart.value = null
}
const statusLabel = (s: ActionStatus) => t(`actions.status.${s}`)
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('actions.title')" width="640px">
    <form class="add" data-testid="action-form" @submit.prevent="add">
      <!-- A real writing area: actions matter, they get room to be written (change feedback-wave-4). -->
      <textarea
        ref="area"
        v-model="text"
        class="field action-area"
        rows="3"
        :maxlength="LIMITS.actionText"
        :placeholder="t('actions.placeholder')"
        :aria-label="t('actions.newLabel')"
        data-testid="action-text"
        @input="grow"
        @keydown.ctrl.enter.prevent="add"
        @keydown.meta.enter.prevent="add"
      />
      <OwnerCombobox v-model="owner" />
      <input
        v-model="due"
        class="field due"
        type="date"
        :aria-label="t('actions.due')"
        :title="t('actions.due')"
        data-testid="action-due"
      />
      <p v-if="source" class="src" data-testid="action-source">
        <Icon name="lucide:sticky-note" aria-hidden="true" />
        <span>{{
          t('actions.fromNote', { text: source.text.length > 80 ? `${source.text.slice(0, 80)}...` : source.text })
        }}</span>
        <button
          class="mini-btn"
          type="button"
          :aria-label="t('actions.detach')"
          data-testid="action-source-clear"
          @click="source = null"
        >
          <Icon name="lucide:x" />
        </button>
      </p>
      <div v-if="llm.port.value" class="smart" data-testid="smart">
        <button
          class="btn btn-sm"
          type="button"
          :disabled="smartBusy || !text.trim()"
          data-testid="smart-ask"
          @click="askSmart"
        >
          <Icon name="lucide:sparkles" /> {{ t(smartBusy ? 'ai.working' : 'ai.smart') }}
        </button>
        <p v-if="smartFailed" class="muted small" role="status" data-testid="smart-failed">{{ t('ai.failed') }}</p>
        <div v-if="smart" class="smart-card" data-testid="smart-result">
          <p class="smart-text">{{ smart.text }}</p>
          <p v-if="smart.result" class="muted small">{{ t('ai.smart.result', { result: smart.result }) }}</p>
          <p v-if="smart.owner || smart.due" class="muted small">
            {{ [smart.owner, smart.due].filter(Boolean).join(' - ') }}
          </p>
          <button class="btn btn-sm btn-primary" type="button" data-testid="smart-use" @click="useSmart">
            <Icon name="lucide:check" /> {{ t('ai.use') }}
          </button>
        </div>
      </div>
      <GatedHint :availability="gate" what="gated.actions" testid="gated-actions" />
      <button class="btn btn-primary" type="submit" :disabled="!gate.allowed" data-testid="action-add">
        <Icon name="lucide:plus" /> {{ t('actions.add') }}
      </button>
    </form>

    <section v-if="ideas && ideas.length" class="sec ideas" data-testid="voted-ideas">
      <div class="ideas-h">
        <h3 class="sec-h"><Icon name="lucide:thumbs-up" aria-hidden="true" /> {{ t('votedIdeas.title') }}</h3>
        <label class="sortl">
          <span class="muted small">{{ t('votedIdeas.sort') }}</span>
          <select
            class="field"
            :value="settings.s.votedSort"
            data-testid="voted-sort"
            @change="settings.patch({ votedSort: ($event.target as HTMLSelectElement).value as VotedSort })"
          >
            <option v-for="m in VOTED_SORTS" :key="m" :value="m">{{ t(SORT_LABEL[m] as never) }}</option>
          </select>
        </label>
      </div>
      <ul class="list">
        <li v-for="i in shownIdeas" :key="i.id" class="idea" :data-testid="`idea-${i.id}`">
          <span class="vcount mono">{{ i.votes }}</span>
          <span class="txt">
            {{ i.title }}
            <small class="muted from"
              >{{ columnTitle(i.columnId) }}<template v-if="i.author"> - {{ i.author }}</template> -
              {{ t('votedIdeas.votes', { n: i.votes }) }}</small
            >
          </span>
          <span v-if="board.actionsBySource.get(i.id)?.length" class="pill">{{
            t('actions.count', { n: board.actionsBySource.get(i.id)!.length })
          }}</span>
          <button
            class="btn btn-sm"
            type="button"
            :disabled="!gate.allowed"
            :aria-label="t('votedIdeas.createFor', { text: clip(i.title) })"
            :data-testid="`idea-create-${i.id}`"
            @click="fromIdea(i)"
          >
            <Icon name="lucide:list-checks" aria-hidden="true" /> {{ t('votedIdeas.create') }}
          </button>
        </li>
      </ul>
      <button
        v-if="ideas.length > TOP"
        class="btn btn-sm btn-ghost more"
        type="button"
        data-testid="voted-more"
        @click="showAll = !showAll"
      >
        {{ showAll ? t('votedIdeas.less') : t('votedIdeas.more', { n: ideas.length }) }}
      </button>
    </section>

    <p v-if="!board.actions.length" class="muted empty">{{ t('actions.empty') }}</p>

    <template
      v-for="section in [
        { key: 'carried', items: carried },
        { key: 'fresh', items: fresh },
      ]"
      :key="section.key"
    >
      <section v-if="section.items.length" class="sec" :data-testid="`actions-${section.key}`">
        <h3 v-if="carried.length" class="sec-h">
          <Icon :name="section.key === 'carried' ? 'lucide:history' : 'lucide:sparkles'" />
          {{ t(section.key === 'carried' ? 'actions.previous' : 'actions.thisRetro') }}
        </h3>
        <ul class="list" :data-testid="section.key === 'fresh' ? 'actions' : undefined">
          <li
            v-for="a in section.items"
            :key="a.id"
            :class="[
              `s-${a.status}`,
              {
                done: a.status === 'done' || a.status === 'dropped',
                hl: !!ui.focusSource && a.sourceNote === ui.focusSource,
              },
            ]"
            :data-testid="`action-${a.id}`"
            :data-status="a.status"
          >
            <input
              v-if="!workflow"
              type="checkbox"
              :checked="a.done"
              :aria-label="t('actions.done', { text: a.text })"
              @change="toggle(a, ($event.target as HTMLInputElement).checked)"
            />
            <select
              v-else
              class="field status"
              :value="a.status"
              :aria-label="t('actions.statusOf', { text: a.text })"
              data-testid="action-status"
              @change="setStatus(a, ($event.target as HTMLSelectElement).value as ActionStatus)"
            >
              <option v-for="s in STATUSES" :key="s" :value="s">{{ statusLabel(s) }}</option>
            </select>
            <span class="txt">
              {{ a.text }}
              <small v-if="a.agent" class="muted from" :title="t('agent.badge')" :data-testid="`agent-${a.id}`"
                ><Icon name="lucide:bot" aria-hidden="true" /> {{ t('agent.label') }}</small
              >
              <button
                v-if="a.sourceNote && jumper.sourceText(a.sourceNote) !== null"
                class="srclink"
                type="button"
                :data-testid="`action-from-${a.id}`"
                @click="jumper.jump(a.sourceNote)"
              >
                <Icon name="lucide:sticky-note" aria-hidden="true" />
                {{ t('actions.fromLink', { text: clip(jumper.sourceText(a.sourceNote) ?? '') }) }}
              </button>
              <small v-else-if="a.sourceNote" class="muted from">{{ t('actions.fromGone') }}</small>
              <small v-if="a.carriedFrom !== null" class="muted from">{{
                a.carriedFrom ? t('actions.from', { title: a.carriedFrom }) : t('actions.carried')
              }}</small>
            </span>
            <span class="meta">
              <span v-if="a.owner" class="pill">{{ a.owner }}</span>
              <span v-if="a.due" class="pill due-pill"><Icon name="lucide:calendar" /> {{ a.due }}</span>
            </span>
            <button
              v-if="entry.canStart.value && sourceIdea(a)"
              class="mini-btn"
              type="button"
              :aria-label="t('estimate.entry.phase')"
              :title="t('estimate.entry.phase')"
              :data-testid="`action-estimate-${a.id}`"
              @click="entry.estimate(sourceIdea(a)!.id, sourceIdea(a)!.columnId)"
            >
              <Icon name="lucide:spade" />
            </button>
            <button
              class="mini-btn"
              type="button"
              :aria-label="t('estimate.entry.room')"
              :title="t('estimate.entry.room')"
              :data-testid="`action-estimate-room-${a.id}`"
              @click="entry.inRoom(a.text)"
            >
              <Icon name="lucide:door-open" />
            </button>
            <button
              class="mini-btn"
              type="button"
              :aria-label="t('actions.delete')"
              @click="board.commands.deleteAction(a.id)"
            >
              <Icon name="lucide:trash" />
            </button>
          </li>
        </ul>
      </section>
    </template>

    <template #footer>
      <button
        v-if="board.actions.length && board.access.canSteer"
        class="btn"
        type="button"
        data-testid="actions-save-team"
        :title="t('actions.saveHint')"
        @click="saveForNextTime"
      >
        <Icon name="lucide:archive" /> {{ t('actions.save') }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.add {
  display: grid;
  grid-template-columns: 1fr 150px 150px auto;
  gap: 0.5rem;
}
/* Owner and date share one height and never grow past their cell (a date field has its own intrinsic width on phones, change hotfix-ux-wave8). */
.add :deep(input.field) {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  height: 2.75rem;
}
.add input[type='date'].field {
  appearance: none;
  -webkit-appearance: none;
  display: block;
  text-align: left;
}
.ideas-h {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}
.sortl {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.sortl .field {
  padding: 0.25rem 0.4rem;
  font-size: var(--fs-sm);
}
.idea {
  grid-template-columns: auto 1fr auto auto;
}
.vcount {
  min-width: 2ch;
  text-align: center;
  font-weight: 800;
  color: var(--accent);
}
.more {
  justify-self: start;
}
.src {
  grid-column: 1 / -1;
  margin: 0;
  display: flex;
  gap: 0.4rem;
  align-items: center;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.sec {
  display: grid;
  gap: 0.25rem;
  margin-top: 0.75rem;
}
.sec-h {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  margin: 0;
  font-size: var(--fs-sm);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
li {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: 0.7rem;
  align-items: center;
  padding: 0.6rem 0;
  border-top: 1px solid var(--border);
  animation: pop-in 0.25s var(--ease);
}
li input[type='checkbox'] {
  width: 20px;
  height: 20px;
  accent-color: var(--accent);
}
.status {
  padding: 0.25rem 0.4rem;
  font-size: var(--fs-sm);
}
.txt {
  display: grid;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.action-area {
  grid-column: 1 / -1;
  min-height: 5.5rem;
  max-height: 15rem;
  resize: vertical;
  line-height: 1.4;
  font: inherit;
}
.from {
  font-size: var(--fs-xs);
}
.srclink {
  justify-self: start;
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  font-size: var(--fs-xs);
  text-align: left;
  cursor: pointer;
  text-decoration: underline;
}
li.hl {
  background: var(--accent-soft);
  border-radius: var(--r-sm);
}
.meta {
  display: inline-flex;
  gap: 0.3rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.due-pill {
  display: inline-flex;
  gap: 0.25rem;
  align-items: center;
}
.done .txt {
  text-decoration: line-through;
  color: var(--muted);
}
.s-blocked .status {
  border-color: var(--danger);
}
.empty {
  text-align: center;
  padding: 1rem;
}
@media (max-width: 640px) {
  .add {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .add .field:first-child,
  .add .btn {
    grid-column: 1 / -1;
  }
  li {
    grid-template-columns: auto 1fr auto;
  }
  .meta {
    grid-column: 2 / -1;
    justify-content: flex-start;
  }
}
.smart {
  display: grid;
  gap: 0.4rem;
  justify-items: start;
}
.smart-card {
  display: grid;
  gap: 0.25rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--r-card, 12px);
  background: var(--surface2);
}
.smart-text,
.smart-card p {
  margin: 0;
}
</style>
