<script setup lang="ts">
import Select from '@retroboard/ui/Select.vue'
import Button from '@retroboard/ui/Button.vue'
import BrandSky from '~/components/BrandSky.vue'
import { NUDGE_KEY } from '~/utils/sync-nudge'
import { type ImportedAction, MIN, presetPhases } from '@retroboard/domain'
import type { AgendaDraft } from '~/components/AgendaEditor.vue'
import type { SetupResult, SetupStep } from '~/components/BoardSetupForm.vue'
import { getTemplate, suggestThemeForDate } from '@retroboard/domain'
import { markSolo } from '~/utils/solo'
import { boardHash, newKeyRing } from '~/utils/invite'
import { meetingMinutes, reminderDelayMs, scalePhases, type CloneSpec, type MeetingInfo } from '@retroboard/application'
import { CLONE_KEY } from '~/utils/clone'
import { getTheme } from '@retroboard/themes'
const { t } = useT()

const theme = useThemeStore()
/** The page is in Studio until a mood is chosen on it (change visual-quality-100); then it previews the mood of the board. */
const picked = ref(false)
function pickTheme(id: string) {
  picked.value = true
  void theme.use(id, false)
}
useSetupAgentTools()
const settings = useSettingsStore()
const router = useRouter()
/** `?kind=poker` creates an estimation room instead of a board (change poker-in-retroboard, S3); the form is a lazy chunk. */
const kindRoute = useRoute()
// Read once mounted: the page is prerendered as the retro form, and the first client render must match it.
const estimating = ref(false)
onMounted(() => {
  estimating.value = kindRoute.query.kind === 'poker'
})
watch(
  () => kindRoute.query.kind,
  (k) => {
    estimating.value = k === 'poker'
  },
)
const PokerStart = defineAsyncComponent({
  loader: () => import('~/components/poker/PokerStart.vue'),
  // The page keeps the brand while the chunk loads; the suspense of the page would ignore a loading component.
  loadingComponent: BrandSky,
  delay: 0,
  suspensible: false,
})
const recents = useRecentsStore()
const advanced = computed(() => settings.s.uiMode === 'advanced')
useHead({ title: computed(() => t('new.pageTitle')) })
useShareText(() => t('new.pageTitle'))

/** A clone started from a board: its structure (or only its open actions) prefills this form (change feedback-wave-7). */
const route = useRoute()
const cloned = ref<CloneSpec | null>(null)
onMounted(() => {
  try {
    const raw = sessionStorage.getItem(CLONE_KEY)
    if (raw && route.query.clone) cloned.value = JSON.parse(raw) as CloneSpec
    sessionStorage.removeItem(CLONE_KEY)
  } catch {
    cloned.value = null
  }
  void theme.use(cloned.value?.themeId ?? settings.s.defaultTheme ?? suggestThemeForDate(new Date()).themeId, false)
  const c = cloned.value
  if (c?.actions?.length) carry.value = c.actions
  if (c?.agenda) {
    agenda.value = {
      enabled: true,
      phases: c.agenda.phases,
      rules: c.agenda.rules,
      autoPublish: c.agenda.autoPublish,
      autoStart: true,
      chain: c.agenda.chain,
    }
    agendaEdited.value = true
  }
  if (!c) applyTeamLook()
})

/** Previous actions to carry over into the new board (team profile or a file). */
const carry = ref<ImportedAction[]>([])
/** Team and project of the new board (changes team-workspaces, creation-team-first): chosen first, in both modes; untouched, simple keeps the last team. */
const team = useTeamStore()
const NEW_TEAM = '__new'
const teamChoice = ref(team.current?.id ?? NEW_TEAM)
const newTeamName = ref('')
const project = ref('')
const projectName = computed(() => project.value.trim() || null)
/** Simple mode: one tap brings the open actions of the team's previous boards (change simple-mode-ux-pass). */
const bring = ref(false)
const offered = computed(() => (cloned.value ? [] : team.carryActions(teamChoice.value, projectName.value)))
watch([bring, offered], ([on, found]) => {
  if (!advanced.value && !cloned.value) carry.value = on ? [...found] : []
})
watch(advanced, (on) => {
  if (on) bring.value = false
})
/** A team starts its next board like its last one: format and series title go to the form, theme and agenda here (change team-workspaces). */
/** `?format=<id>` (the "Start this format" link of a format page, change public-launch) wins over the team's default format. */
const linkedFormat = computed(() => {
  const f = String(route.query.format ?? '')
  return getTemplate(f) ? f : null
})
const prefill = computed(() => {
  const d = team.defaultsOf(teamChoice.value)
  const templateId = linkedFormat.value ?? d?.templateId
  return {
    key: teamChoice.value,
    ...(templateId ? { templateId } : {}),
    ...(linkedFormat.value ? { linked: true } : {}),
    title: team.suggestTitle(teamChoice.value),
  }
})
function applyTeamLook() {
  const d = team.defaultsOf(teamChoice.value)
  if (!d) return
  if (d.themeId) void theme.use(d.themeId, false)
  if (d.agenda) {
    agenda.value = { enabled: true, autoStart: true, chain: true, ...d.agenda }
    agendaEdited.value = true
  }
}
watch(teamChoice, () => {
  if (!cloned.value) applyTeamLook()
})
/** Default: the one-hour agenda (spec: 8 phases, 60 minutes) unless the facilitator edits it. */
const agenda = ref<AgendaDraft>({
  enabled: true,
  phases: presetPhases(60),
  rules: true,
  autoPublish: true,
  autoStart: true,
  chain: true,
})
/** The time available in the format picker picks the closest agenda preset, until the agenda is edited by hand (#224). */
const agendaEdited = ref(false)
function onAgenda(next: AgendaDraft) {
  agenda.value = next
  agendaEdited.value = true
}
/** A format with an agenda of its own (the backlog refinement) brings it, until the agenda is edited by hand; leaving that format restores the one-hour preset. */
const formatAgenda = ref(false)
function onFormat(id: string) {
  if (agendaEdited.value) return
  const own = getTemplate(id)?.agenda
  if (own) agenda.value = { ...agenda.value, phases: own.map((p) => ({ ...p })) }
  else if (formatAgenda.value) agenda.value = { ...agenda.value, phases: presetPhases(60) }
  formatAgenda.value = !!own
}
function onMinutes(minutes: number) {
  if (agendaEdited.value || formatAgenda.value) return
  const preset = ([30, 45, 60, 90] as const).find((n) => n >= minutes) ?? 90
  agenda.value = { ...agenda.value, phases: presetPhases(preset) }
}
/** An imported calendar invitation (change calendar-agenda-import): the agenda is sized to its length and a reminder is armed for its start. */
const sized = ref<number | null | undefined>(undefined)
const reminding = ref(false)
let reminder: ReturnType<typeof setTimeout> | undefined
function onMeeting(m: MeetingInfo) {
  const minutes = meetingMinutes(m.durationMs)
  if (minutes !== null) {
    agenda.value = { ...agenda.value, phases: scalePhases(agenda.value.phases, minutes * MIN) }
    agendaEdited.value = true
  }
  sized.value = minutes
  clearTimeout(reminder)
  reminding.value = false
  const delay = m.start === null ? null : reminderDelayMs(m.start, Date.now())
  if (delay !== null)
    reminder = setTimeout(() => {
      reminding.value = true
    }, delay)
}
onBeforeUnmount(() => clearTimeout(reminder))
const { $ports } = useNuxtApp()
// "Try solo" lands here with solo preselected: same form, same engine, the relay just lives in this tab.
const soloMode = ref(useRoute().query.solo === '1')
/** The advanced creation flow is a short stepper; simple mode keeps the one-page form (change board-creation-v2). */
const STEPS: readonly SetupStep[] = ['team', 'format', 'voting', 'actions', 'access', 'review']
const stepId = ref<SetupStep>('team')
const step = computed<SetupStep | null>(() => (advanced.value ? stepId.value : null))
const stepIndex = computed(() => STEPS.indexOf(stepId.value))
const show = (s: SetupStep) => !advanced.value || stepId.value === s
const go = (by: number) => {
  stepId.value = STEPS[Math.max(0, Math.min(STEPS.length - 1, stepIndex.value + by))]!
}
/** Quick start: with a saved team, one click creates the board with the team's defaults and the next title. */
const setupForm = ref<{ quick: () => void } | null>(null)
const quickTeam = computed(() =>
  teamChoice.value === NEW_TEAM ? null : (team.teams.find((x) => x.id === teamChoice.value) ?? null),
)
const hasProfile = computed(() => !!quickTeam.value && !!team.defaultsOf(teamChoice.value))
async function create({ passcode, maxParticipants, ...form }: SetupResult) {
  const a = agenda.value
  const setup: SetupResult = {
    ...form,
    ...(carry.value.length ? { importActions: carry.value } : {}),
    ...(cloned.value?.columns?.length ? { columns: cloned.value.columns } : {}),
    ...(a.enabled && a.phases.length
      ? {
          agenda: {
            phases:
              form.votingEnabled === false ? a.phases.filter((p) => p.kind !== 'vote' && p.kind !== 'rank') : a.phases,
            rules: a.rules,
            autoPublish: a.autoPublish,
            chain: a.chain !== false,
            ...(a.autoStart ? { autoStart: true } : {}),
            ...(a.progressBar === false ? { progressBar: false } : {}),
          },
        }
      : {}),
  }
  const ring = {
    ...newKeyRing(),
    ...(passcode && !soloMode.value ? { passcode: true } : {}),
    ...(maxParticipants !== undefined && !soloMode.value ? { maxParticipants } : {}),
  }
  if (soloMode.value) markSolo(ring.roomId)
  const chosen =
    teamChoice.value === NEW_TEAM && newTeamName.value.trim()
      ? team.create(newTeamName.value)
      : (team.teams.find((x) => x.id === teamChoice.value) ?? team.ensureTeam())
  team.assign(ring.roomId, chosen.id, projectName.value)
  team.remember(chosen.id, {
    templateId: setup.templateId,
    themeId: setup.themeId,
    title: setup.title,
    at: Date.now(),
    ...(setup.agenda ? { agenda: setup.agenda } : {}),
  })
  try {
    sessionStorage.setItem(`retroboard:init:${ring.roomId}`, JSON.stringify(setup))
  } catch {
    /* the board page will ask for the passcode */
  }
  // This tab made the board: the sync nudge may follow it (change sync-ux, group 3).
  try {
    sessionStorage.setItem(`${NUDGE_KEY}:${ring.roomId}`, '1')
  } catch {
    /* no nudge */
  }
  // The board page reads the passcode from the sealed device vault, never from a clear-text hand-off.
  if (passcode && !soloMode.value) {
    try {
      await $ports.vault.set(ring.roomId, passcode)
    } catch {
      /* the board page will ask for the passcode */
    }
  }
  const hash = boardHash({ kind: 'encrypted', ring }, 'facilitator')
  // The library entry is written while the board page opens, not after its first event: a tab left right after creating must keep it.
  void recents.touch(ring.roomId, setup.title, setup.themeId, hash)
  void router.push({ path: '/boards', hash })
}
</script>

<template>
  <PokerStart v-if="estimating" />
  <div v-else class="new">
    <AmbientLayer v-if="picked" />
    <BrandSky v-else />
    <header class="top">
      <NuxtLink to="/" class="back"
        ><Icon name="lucide:arrow-left" /><BrandMark :size="28" tile /> {{ t('brand.name') }}</NuxtLink
      >
      <ProfileButton />
    </header>
    <main id="main" class="wrap">
      <h1 data-testid="new-title">{{ t('new.title') }}</h1>
      <KindSwitch kind="retro" />
      <p class="lede">{{ themeText(picked ? theme.theme : getTheme('studio')).hero }}</p>
      <div class="modebar">
        <p class="muted small" :data-testid="advanced ? 'new-advanced-note' : 'new-simple-note'">
          {{ t(advanced ? 'new.advanced.note' : 'new.simple.note') }}
        </p>
      </div>
      <!-- Back from a board lands here: the way back to it must be visible, not a new empty form (#222). -->
      <section v-if="recents.items.length" class="card panel resume" data-testid="new-resume">
        <h2>{{ t('new.resume.title') }}</h2>
        <RecentBoards :limit="3" testid="new-resume-list" />
      </section>
      <nav v-if="advanced" class="steps hollow" :aria-label="t('new.step.nav')" data-testid="new-steps">
        <button
          v-for="(id, i) in STEPS"
          :key="id"
          type="button"
          class="step"
          :class="{ on: stepId === id }"
          :aria-current="stepId === id ? 'step' : undefined"
          :data-testid="`step-${id}`"
          @click="stepId = id"
        >
          <span class="n">{{ i + 1 }}</span><span class="lab">{{ t(`new.step.${id}`) }}</span>
        </button>
      </nav>
      <div v-if="hasProfile" class="quick" data-testid="new-quick">
        <Button data-testid="quick-start" @click="setupForm?.quick()">
          <Icon name="lucide:zap" /> {{ t('new.quick') }}
        </Button>
        <span class="muted small">{{ t('new.quick.hint', { team: quickTeam!.name }) }}</span>
      </div>
      <section v-if="advanced" v-show="show('team')" class="card panel team" data-testid="team-card">
        <h2 class="h2"><Icon name="lucide:users-round" /> {{ t('team.title') }}</h2>
        <p class="muted" data-testid="team-intro">{{ t('team.intro') }}</p>
        <div class="team-row">
          <label class="team-f">
            <span>{{ t('team.team') }}</span>
            <Select
              v-model="teamChoice"
              :options="[
                ...team.teams.map((x) => ({ value: x.id, label: `${x.emoji} ${x.name}` })),
                { value: NEW_TEAM, label: t('team.new') },
              ]"
              data-testid="team-select"
            />
          </label>
          <label v-if="teamChoice === NEW_TEAM" class="team-f">
            <span>{{ t('team.name') }}</span>
            <input v-model="newTeamName" class="field" maxlength="40" data-testid="team-name" />
          </label>
          <label class="team-f">
            <span>{{ t('team.project') }}</span>
            <input v-model="project" class="field" maxlength="40" list="team-projects" data-testid="team-project" />
            <datalist id="team-projects">
              <option v-for="p in team.projects(teamChoice)" :key="p" :value="p" />
            </datalist>
          </label>
        </div>
      </section>
      <section class="card panel">
        <ToggleSwitch
          v-if="advanced || soloMode"
          v-show="show('access')"
          v-model="soloMode"
          plain
          row-class="solo-line"
          row-testid="new-solo-line"
          :label="t('new.soloMode')"
          :hint="t('new.soloMode.hint')"
          data-testid="new-solo-switch"
        />
        <ToggleSwitch
          v-if="advanced"
          v-show="show('access')"
          plain
          row-class="solo-line"
          row-testid="new-presenter-line"
          :label="t('new.presenterMenus')"
          :hint="t('new.presenterMenus.hint')"
          :model-value="settings.s.presenterHideMenus"
          data-testid="new-presenter-switch"
          @update:model-value="(on: boolean) => settings.patch({ presenterHideMenus: on })"
        />
        <p v-if="cloned" class="clone-banner" role="status" data-testid="clone-banner">
          <Icon name="lucide:copy" /> {{ t(cloned.kind === 'actions' ? 'clone.banner.actions' : 'clone.banner') }}
        </p>
        <p v-if="reminding" class="clone-banner" role="status" data-testid="calendar-reminder">
          <Icon name="lucide:alarm-clock" /> {{ t('calendar.reminder') }}
        </p>
        <p v-if="sized !== undefined" class="clone-banner" role="status" data-testid="calendar-sized">
          <Icon name="lucide:calendar-check" />
          {{ sized === null ? t('calendar.notSized') : t('calendar.sized', { n: sized }) }}
        </p>
        <BoardSetupForm
          ref="setupForm"
          :step="step"
          :clone-title="cloned?.title"
          :with-passcode="!soloMode"
          :theme-id="theme.themeId"
          :prefill="prefill"
          :series="team.seriesOf(teamChoice)"
          :submit-label="t('new.submit')"
          @update:theme-id="pickTheme"
          @update:minutes="onMinutes"
          @update:format="onFormat"
          @meeting="onMeeting"
          @next="go(1)"
          @submit="create"
        >
          <template v-if="!advanced" #after-format>
            <div class="simple-extras" data-testid="setup-simple-extras">
              <ToggleSwitch
                plain
                row-class="tile line"
                :label="t('agenda.use')"
                :hint="t('agenda.use.simple.hint')"
                :model-value="agenda.enabled"
                data-testid="agenda-enabled"
                @update:model-value="(on: boolean) => (agenda = { ...agenda, enabled: on })"
              />
              <ToggleSwitch
                v-if="agenda.enabled"
                plain
                row-class="tile line"
                :label="t('agenda.progressBar')"
                :hint="t('agenda.progressBar.hint')"
                :model-value="agenda.progressBar !== false"
                data-testid="agenda-progress-bar"
                @update:model-value="(on: boolean) => (agenda = { ...agenda, progressBar: on })"
              />
              <ToggleSwitch
                v-if="offered.length"
                v-model="bring"
                plain
                row-class="tile line"
                :label="t('carry.offer', { n: offered.length })"
                :hint="t('carry.offer.hint')"
                data-testid="carry-offer"
              />
            </div>
          </template>
        </BoardSetupForm>
      </section>
      <section v-if="advanced" v-show="show('format')" class="card panel">
        <AgendaEditor :model-value="agenda" @update:model-value="onAgenda" />
      </section>
      <section v-if="advanced" v-show="show('actions')" class="card panel">
        <CarryOverPicker v-model="carry" :team-id="teamChoice" :project="projectName" />
      </section>
      <!-- One bar, always in view: Back, then Next or (last step) Create. It submits the form by id (change create-actions-visible). -->
      <div v-if="advanced" class="stepnav glass float bar" data-testid="step-nav">
        <Button :disabled="stepIndex === 0" data-testid="step-back" @click="go(-1)">
          <Icon name="lucide:arrow-left" /> {{ t('new.step.back') }}
        </Button>
        <Button variant="primary" v-if="stepIndex < STEPS.length - 1" data-testid="step-next" @click="go(1)">
          {{ t('new.step.next') }} <Icon name="lucide:arrow-right" />
        </Button>
        <Button variant="primary" v-else type="submit" form="board-setup-form" data-testid="setup-submit">
          <Icon name="lucide:rocket" /> {{ t('new.submit') }}
        </Button>
      </div>
      <ModeEscape surface="creation" />
      <p class="foot muted">
        {{ t('new.foot') }}
        <button class="link" type="button" data-testid="solo-new" @click="soloMode = true">{{ t('new.solo') }}</button>
      </p>
      <LegalLinks class="legal" />
    </main>
  </div>
</template>

<style scoped>
.clone-banner {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  margin: 0 0 0.75rem;
  padding: 0.6rem 0.8rem;
  border-radius: var(--r-sm);
  background: var(--accent-soft);
  font-size: var(--fs-sm);
}
.wrap > * {
  min-width: 0;
}
.new {
  position: relative;
  min-height: 100dvh;
}
.top {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1040px;
  margin: 0 auto;
  padding: 1rem;
}
.back {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text);
  font-weight: var(--fw-bold);
  text-decoration: none;
}
.wrap {
  position: relative;
  z-index: 1;
  display: flex; /* a flex column, not a grid: the sticky step bar sticks only inside a container that spans the page */
  flex-direction: column;
  gap: 1.4rem;
  width: min(1040px, 100% - 2rem);
  margin: 0 auto;
  padding: 1rem 0 3rem;
}
h1 {
  font-size: clamp(2.4rem, 7vw, 4rem);
  letter-spacing: -0.03em;
}
.h2 {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 0;
  font-size: var(--fs-lg);
}
.team {
  display: grid;
  gap: 0.6rem;
}
.team.compact {
  gap: 0.4rem;
}
.team-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.team-f {
  display: grid;
  gap: 0.25rem;
  flex: 1 1 14rem;
  font-weight: var(--fw-semi);
}
/* The steps of the form are one segmented choice: a hollow, the open step raised in it. */
.steps {
  display: flex;
  flex-wrap: wrap;
  align-self: start;
  gap: 2px;
}
.step {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0.3rem 0.8rem;
  border-radius: var(--r-pill);
  color: var(--text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  cursor: pointer;
}
/* Phones: six round numbers on one line, only the current step keeps its name. */
@media (max-width: 600px) {
  .steps {
    flex-wrap: nowrap;
    gap: 0.3rem;
  }
  .step {
    padding: 0.3rem;
  }
  .step:not(.on) .lab {
    display: none;
  }
  .step.on {
    flex: 1 1 auto;
    min-width: 0;
  }
}
.step .n {
  display: grid;
  place-items: center;
  width: 1.4rem;
  height: 1.4rem;
  border-radius: 50%;
  background: var(--hollow);
  font-size: var(--fs-xs);
  font-weight: 800;
}
.step.on .n {
  background: var(--accent);
  color: var(--accent-ink);
}
.quick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
}
.stepnav {
  position: sticky;
  bottom: calc(var(--sp-3) + env(safe-area-inset-bottom));
  z-index: 5;
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin: 0;
}
.stepnav .btn {
  min-height: 3rem;
}
.stepnav .btn-primary {
  flex: 1 1 auto;
  max-width: 20rem;
  justify-content: center;
}
.simple-extras {
  display: grid;
  gap: 0.8rem;
}
.solo-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}
.solo-line span {
  display: grid;
  gap: 0.15rem;
}
.lede {
  max-width: 56ch;
  font-size: var(--fs-lg);
  color: var(--muted);
}
.panel {
  padding: clamp(1rem, 3vw, 2rem);
}
.resume h2 {
  margin: 0 0 0.5rem;
  font-size: var(--fs-lg);
}
.modebar {
  display: flex;
  align-items: flex-start;
  gap: 0.8rem 1.2rem;
  flex-wrap: wrap;
}
/* The switch keeps its place in both modes: left aligned, and the note is always there (change hotfix-ux-wave8). */
.modebar :deep(.mode) {
  margin: 0;
  justify-self: start;
  align-self: flex-start;
  flex: none;
}
.modebar .small {
  margin: 0;
  font-size: var(--fs-sm);
  max-width: 62ch;
}
/* On a phone the bar is centred again (change hotfix-ux-wave8). */
@media (max-width: 600px) {
  .modebar {
    align-items: center;
  }
  .modebar :deep(.mode) {
    align-self: center;
  }
}
.foot {
  display: grid;
  gap: 0.4rem;
  font-size: var(--fs-sm);
}
.link {
  justify-self: start;
  border: 0;
  background: none;
  padding: 0;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
  font-weight: var(--fw-semi);
}
</style>
