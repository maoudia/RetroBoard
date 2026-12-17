<script setup lang="ts">
import { AGENT_MAX_IDEAS_LIMIT, AGENT_SCOPES, type AgentScope, LIMITS } from '@retroboard/domain'
/** Facilitators invite AI agents, follow their sessions and end or extend them (change retro-mcp-and-agent-sessions). */
const { t } = useT()
const board = useBoardStore()
const ui = useUiStore()
const { push } = useToasts()
const open = computed({
  get: () => ui.dialog === 'agents',
  set: (v) => {
    if (!v && ui.dialog === 'agents') ui.close()
  },
})

const name = ref('')
const scopes = ref<AgentScope[]>(['read', 'idea', 'feedback'])
const maxIdeas = ref(5)
const minutes = ref(30)
const link = ref('')
function setScope(s: AgentScope, on: boolean) {
  scopes.value = on ? [...scopes.value, s] : scopes.value.filter((x) => x !== s)
}
const valid = computed(
  () =>
    !!name.value.trim() &&
    scopes.value.length > 0 &&
    maxIdeas.value >= 0 &&
    maxIdeas.value <= AGENT_MAX_IDEAS_LIMIT &&
    minutes.value >= 1,
)

async function create() {
  const fragment = await board.inviteAgent({
    name: name.value.trim(),
    scopes: [...scopes.value],
    maxIdeas: maxIdeas.value,
    minutes: minutes.value,
  })
  if (!fragment) {
    push(t('agents.failed'), 'warn')
    return
  }
  link.value = `${window.location.origin}/boards#${fragment}`
  name.value = ''
}
const exporter = useExportAction()
const copy = () => exporter.copy({ text: link.value, done: t('share.copied') })

const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock = setInterval(() => {
    now.value = Date.now()
  }, 10_000)
})
onBeforeUnmount(() => clearInterval(clock))
const sessions = computed(() =>
  (board.snapshot?.agents ?? []).map((a) => {
    const left = Math.ceil((a.exp - now.value) / 60_000)
    return {
      ...a,
      running: !a.revoked && left > 0,
      state: a.revoked ? t('agents.stopped') : left > 0 ? t('agents.left', { n: left }) : t('agents.ended'),
    }
  }),
)
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('agents.title')" width="520px">
    <p class="muted">{{ t('agents.intro') }}</p>
    <form class="form" data-testid="agent-form" @submit.prevent="create">
      <label class="line"
        ><span>{{ t('agents.name') }}</span
        ><input v-model="name" class="field" :maxlength="LIMITS.displayName" required data-testid="agent-name"
      /></label>
      <fieldset>
        <legend>{{ t('agents.scopes') }}</legend>
        <ToggleSwitch
          v-for="s in AGENT_SCOPES"
          :key="s"
          plain
          :label="t(`agents.scope.${s}` as never)"
          :model-value="scopes.includes(s)"
          :data-testid="`agent-scope-${s}`"
          @update:model-value="(on: boolean) => setScope(s, on)"
        />
      </fieldset>
      <label class="line"
        ><span>{{ t('agents.maxIdeas') }}</span
        ><input
          v-model.number="maxIdeas"
          class="field"
          type="number"
          min="0"
          :max="AGENT_MAX_IDEAS_LIMIT"
          data-testid="agent-max"
      /></label>
      <label class="line"
        ><span>{{ t('agents.minutes') }}</span
        ><input v-model.number="minutes" class="field" type="number" min="1" max="480" data-testid="agent-minutes"
      /></label>
      <button class="btn btn-primary" type="submit" :disabled="!valid" data-testid="agent-create">
        <Icon name="lucide:bot" aria-hidden="true" /> {{ t('agents.create') }}
      </button>
    </form>
    <section v-if="link" class="form" data-testid="agent-result">
      <p class="warn small"><Icon name="lucide:triangle-alert" aria-hidden="true" /> {{ t('agents.warn') }}</p>
      <div class="row">
        <input
          class="field mono"
          :value="link"
          readonly
          :aria-label="t('agents.link')"
          data-testid="agent-link"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <button class="btn" type="button" data-testid="agent-copy" @click="copy">
          <Icon name="lucide:copy" /> {{ t('share.copy') }}
        </button>
      </div>
      <p class="muted small">{{ t('agents.use') }}</p>
    </section>
    <section v-if="sessions.length" class="form" data-testid="agent-sessions">
      <h3>{{ t('agents.sessions') }}</h3>
      <ul class="list">
        <li v-for="a in sessions" :key="a.key" data-testid="agent-session">
          <span
            ><strong>{{ a.name }}</strong>
            <small class="muted">{{ t('agents.used', { used: a.used, max: a.maxIdeas }) }} · {{ a.state }}</small></span
          >
          <span v-if="!a.revoked" class="row">
            <button
              class="btn btn-sm"
              type="button"
              data-testid="agent-extend"
              @click="
                board.changeAgent(a.key, {
                  t: 'extend',
                  minutes: (a.running ? Math.ceil((a.exp - now) / 60_000) : 0) + 10,
                })
              "
            >
              <Icon name="lucide:timer" aria-hidden="true" /> {{ t('agents.extend') }}
            </button>
            <button
              class="btn btn-sm"
              type="button"
              data-testid="agent-stop"
              @click="board.changeAgent(a.key, { t: 'stop' })"
            >
              <Icon name="lucide:square" aria-hidden="true" /> {{ t('agents.stop') }}
            </button>
          </span>
        </li>
      </ul>
    </section>
  </BaseDialog>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--sp-3);
}
.line {
  display: grid;
  gap: var(--sp-1);
}
fieldset {
  display: grid;
  gap: var(--sp-1);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  padding: var(--sp-2) var(--sp-3);
}
.row {
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.row .field {
  flex: 1;
  min-width: 0;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-2);
}
.list li {
  display: flex;
  gap: var(--sp-2);
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
}
.warn {
  margin: 0;
  font-weight: 600;
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
h3 {
  font-size: var(--fs-md);
  margin: 0;
}
</style>
