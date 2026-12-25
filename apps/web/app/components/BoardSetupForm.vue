<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
import Button from '@retroboard/ui/Button.vue'
import {
  capParticipants,
  DEFAULT_VOTE_LIMIT,
  LIMITS,
  DEFAULT_TEMPLATE_ID,
  MIN_PARTICIPANTS,
  planCap,
  getTemplate,
  localizeTemplate,
  type CloneColumn,
  type ImportedAction,
  type PhaseInput,
} from '@retroboard/domain'
import { nextTitle } from '~/utils/next-title'
import { meetingTitle, type MeetingInfo } from '@retroboard/application'

export interface SetupResult {
  votingEnabled?: boolean
  voteLimit?: number
  secretVoting?: boolean
  voteStyle?: 'updown'
  templateId: string
  themeId: string
  title: string
  locale?: 'fr' | 'en'
  passcode?: string
  importActions?: ImportedAction[]
  columns?: CloneColumn[]
  agenda?: {
    phases: PhaseInput[]
    rules: boolean
    autoPublish: boolean
    autoStart?: boolean
    chain?: boolean
    progressBar?: boolean
  }
  facilitation?: 'everyone' | 'one'
  announceArrivals?: boolean
  announcePublish?: boolean
  votable?: boolean[]
  maxParticipants?: number
}

/** The steps of the advanced creation flow (change board-creation-v2); simple mode shows everything on one page (no step). */
export type SetupStep = 'team' | 'format' | 'voting' | 'actions' | 'access' | 'review'

const { t, locale } = useT()
/** Simple keeps the title, an automatic password, the theme, the format and the timed agenda; facilitation, popups, voting, ambient effects and the custom passcode are advanced (changes simple-advanced-mode, simple-mode-ux-pass). */
const appSettings = useSettingsStore()
const advanced = computed(() => appSettings.s.uiMode === 'advanced')
/** withPasscode: only on /new (the passcode is fixed at creation, it derives the content key). */
const props = defineProps<{
  /** The step shown (advanced stepper); absent: the whole form. */ step?: SetupStep | null
  themeId: string
  submitLabel: string
  withPasscode?: boolean
  /** A cloned board proposes its title (change feedback-wave-7). */ cloneTitle?: string
  /** The chosen team's way of starting a board (change team-workspaces): its format and the next title of its series. */ prefill?: {
    key: string
    templateId?: string
    /** The format comes from a link, not from the team: show it selected in the full list. */ linked?: boolean
    title?: string | null
  }
  /** The team's latest retro, to number the title of a recurring invitation (change calendar-agenda-import). */ series?: {
    title: string
    at: number
  } | null
}>()
const emit = defineEmits<{
  'update:themeId': [id: string]
  submit: [result: SetupResult]
  'update:minutes': [minutes: number]
  'update:format': [id: string]
  meeting: [meeting: MeetingInfo]
  next: []
}>()
const show = (s: SetupStep) => !props.step || props.step === s

const d = new Date()
const title = ref(
  t('setup.defaultTitle', {
    date: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
  }),
)
/** The next number after my last retro's title (change board-creation-v2), unless the person already typed. */
const recents = useRecentsStore()
const dated = title.value
const typed = ref(false)
watch(
  () => recents.items[0]?.title,
  (prev) => {
    const next = nextTitle(prev)
    if (next && !typed.value && title.value === dated) title.value = next
  },
  { immediate: true },
)
watch(
  () => props.cloneTitle,
  (v) => {
    if (v) {
      title.value = v
      typed.value = true
    }
  },
  { immediate: true },
)
const templateId = ref<string>(DEFAULT_TEMPLATE_ID)
// The page may hold an agenda of its own for a format (change board-estimation-phase).
watch(templateId, (id) => emit('update:format', id), { immediate: true })
/** A format picked by hand is kept when the team changes (change creation-team-first). */
const picked = ref(false)
watch(
  () => props.prefill,
  (p) => {
    if (!p || props.cloneTitle) return
    if (p.templateId && getTemplate(p.templateId) && (!picked.value || p.linked)) templateId.value = p.templateId
    if (p.title && !typed.value) title.value = p.title
  },
  { immediate: true },
)
/** Votes per person and sealed ballot (advanced): applied right after the board exists. */
const voteLimit = ref<number>(DEFAULT_VOTE_LIMIT)
const secretVoting = ref(false)
const voteStyle = ref<'dots' | 'updown'>('dots')
/** Voting on or off for the whole board: off removes the voting bar, the vote buttons and the vote phases. */
const votingOn = ref(true)
const passcode = ref('')
/** Most participants (change board-creation-v2): the plan's cap by default; a lower value rides in the invitation link and the genesis. */
const plan = planCap()
const maxParticipants = ref<number>(plan)
const cap = computed(() => capParticipants(maxParticipants.value))
/** "Everyone facilitates" is the default; "One facilitator" keeps the roles. */
const facilitation = ref<'everyone' | 'one'>('everyone')
/** Arrival popups are on by default; the activity feed always lists them. */
const announceArrivals = ref(true)
// Publish announcement (change publish-announcements): off unless my personal default says on; simple mode applies that default without a toggle.
const announcePublish = ref(appSettings.s.announcePublish)
/** Votes per column of the chosen format (change column-voting-scope): the format's defaults, editable here. */
const tpl = computed(() => {
  const x = getTemplate(templateId.value)
  return x ? localizeTemplate(x, locale.value) : null
})
const votable = ref<boolean[]>([])
watch(
  tpl,
  (x) => {
    votable.value = (x?.columns ?? []).map((c) => c.votable !== false)
  },
  { immediate: true },
)
const customVotable = computed(() =>
  (tpl.value?.columns ?? []).some((c, i) => (c.votable !== false) !== votable.value[i]),
)

/** A calendar invitation read on this device proposes the title (a weekly one moves the series on); the agenda is sized by the page. */
function onMeeting(m: MeetingInfo) {
  const next = meetingTitle(m, props.series ?? null)
  if (next) {
    title.value = next
    typed.value = true
  }
  emit('meeting', m)
}

// A browser agent (WebMCP) may prepare the form; the human still reviews it and clicks Create.
const agent = useAgentStore()
watch(
  () => agent.setupDraft,
  (draft) => {
    if (!draft) return
    templateId.value = draft.templateId
    if (draft.title) title.value = draft.title
    if (draft.themeId) emit('update:themeId', draft.themeId)
    agent.setupDraft = null
  },
  { immediate: true },
)

/** Creating without a passcode is an informed choice: the risks are stated first. */
const confirmOpen = ref(false)
const result = (): SetupResult => ({
  templateId: templateId.value,
  themeId: props.themeId,
  title: title.value.trim() || t('setup.fallbackTitle'),
  locale: locale.value,
  facilitation: facilitation.value,
  announceArrivals: announceArrivals.value,
  announcePublish: announcePublish.value,
  ...(advanced.value && voteLimit.value !== DEFAULT_VOTE_LIMIT
    ? {
        voteLimit: Math.min(
          LIMITS.maxVotes,
          Math.max(LIMITS.minVotes, Math.round(voteLimit.value) || DEFAULT_VOTE_LIMIT),
        ),
      }
    : {}),
  ...(advanced.value && !votingOn.value ? { votingEnabled: false } : {}),
  ...(advanced.value && votingOn.value && secretVoting.value ? { secretVoting: true } : {}),
  ...(advanced.value && votingOn.value && voteStyle.value === 'updown' ? { voteStyle: 'updown' as const } : {}),
  ...(customVotable.value ? { votable: [...votable.value] } : {}),
  ...(props.withPasscode && passcode.value ? { passcode: passcode.value } : {}),
  ...(cap.value < plan ? { maxParticipants: cap.value } : {}),
})
/** Quick start (change board-creation-v2): the team's defaults and the next title, as the form holds them, in one click. */
function quick() {
  emit('submit', result())
}
defineExpose({ quick })
function onSubmit() {
  if (props.step && props.step !== 'review') {
    emit('next')
    return
  }
  if (props.withPasscode && !passcode.value.trim()) {
    confirmOpen.value = true
    return
  }
  emit('submit', result())
}
</script>

<template>
  <form id="board-setup-form" class="setup" data-testid="setup-form" @submit.prevent="onSubmit">
    <label v-show="show('team')" class="lbl"
      >{{ t('setup.name') }}
      <input
        v-model="title"
        class="field"
        :maxlength="LIMITS.boardTitle"
        data-testid="setup-title"
        @input="typed = true"
      />
    </label>

    <CalendarImport v-show="show('team')" @apply="onMeeting" />

    <PasscodeField v-if="withPasscode" v-show="show('access')" v-model="passcode" :advanced="advanced" />

    <section v-show="show('format')" class="block" data-testid="setup-theme">
      <h3><span class="n">1</span> {{ t('setup.step1') }}</h3>
      <ThemePicker :model-value="themeId" @update:model-value="emit('update:themeId', $event)" />
      <ToggleSwitch
        v-if="advanced"
        plain
        row-class="tile line"
        :label="t('setup.ambient')"
        :hint="t('setup.ambient.hint')"
        :model-value="appSettings.s.ambient"
        data-testid="setup-ambient"
        @update:model-value="(on: boolean) => appSettings.patch({ ambient: on })"
      />
    </section>

    <section v-show="show('format')" class="block">
      <h3><span class="n">2</span> {{ t('setup.step2') }}</h3>
      <TemplatePicker
        v-model="templateId"
        :theme-id="themeId"
        :show-all="prefill?.linked"
        @update:model-value="picked = true"
        @update:minutes="emit('update:minutes', $event)"
      />
    </section>

    <!-- Simple mode: the timed agenda switch and the one-tap carry-over offer (change simple-mode-ux-pass). -->
    <slot name="after-format" />

    <div v-if="advanced" class="adv" data-testid="setup-advanced">
      <fieldset v-show="show('access')" class="tile fac" data-testid="setup-facilitation">
        <legend class="lbl">{{ t('setup.fac.title') }}</legend>
        <label class="opt"
          ><input
            v-model="facilitation"
            type="radio"
            name="facilitation"
            value="everyone"
            data-testid="setup-fac-everyone"
          />
          <span
            ><strong>{{ t('setup.fac.everyone') }}</strong
            ><small class="muted">{{ t('setup.fac.everyone.hint') }}</small></span
          ></label
        >
        <label class="opt"
          ><input v-model="facilitation" type="radio" name="facilitation" value="one" data-testid="setup-fac-one" />
          <span
            ><strong>{{ t('setup.fac.single') }}</strong
            ><small class="muted">{{ t('setup.fac.single.hint') }}</small></span
          ></label
        >
      </fieldset>

      <fieldset v-show="show('voting')" class="tile votes" data-testid="setup-voting">
        <legend class="lbl">{{ t('setup.voting') }}</legend>
        <ToggleSwitch
          v-model="votingOn"
          plain
          :label="t('setup.voting.enabled')"
          :hint="t('setup.voting.enabled.hint')"
          data-testid="setup-voting-enabled"
        />
        <template v-if="votingOn">
          <div class="opt vote-style">
            <span
              ><strong>{{ t('setup.voteStyle') }}</strong></span
            >
            <Segmented
              :label="t('setup.voteStyle')"
              :model-value="voteStyle"
              :options="
                segOptions(
                  ['dots', 'updown'] as const,
                  (v) => t(`options.voteStyle.${v}`),
                  (v) => `setup-vote-style-${v}`,
                )
              "
              @update:model-value="voteStyle = $event"
            />
          </div>
          <label v-if="voteStyle === 'dots'" class="opt votes-per">
            <input
              v-model.number="voteLimit"
              class="field num"
              type="number"
              :min="LIMITS.minVotes"
              :max="LIMITS.maxVotes"
              inputmode="numeric"
              data-testid="setup-vote-limit"
            />
            <span
              ><strong>{{ t('options.votesPer') }}</strong
              ><small class="muted">{{ t('options.votesPer.hint') }}</small></span
            >
          </label>
          <ToggleSwitch
            v-model="secretVoting"
            plain
            :label="t('options.secret')"
            :hint="t('options.secret.hint')"
            data-testid="setup-secret"
          />
        </template>
      </fieldset>

      <details v-if="tpl" v-show="show('voting')" class="tile votable" data-testid="setup-votable" open>
        <summary class="lbl">{{ t('setup.votable') }}</summary>
        <p class="muted small">{{ t('setup.votable.hint') }}</p>
        <ToggleSwitch
          v-for="(c, i) in tpl.columns"
          :key="`${templateId}-${i}`"
          v-model="votable[i]"
          plain
          :label="c.title"
          :data-testid="`setup-votable-${i}`"
        />
      </details>

      <fieldset v-show="show('access')" class="tile cap" data-testid="setup-cap">
        <legend class="lbl">{{ t('setup.cap.title') }}</legend>
        <label class="opt votes-per">
          <input
            v-model.number="maxParticipants"
            class="field num"
            type="number"
            :min="MIN_PARTICIPANTS"
            :max="plan"
            inputmode="numeric"
            data-testid="setup-max-participants"
          />
          <span
            ><strong>{{ t('setup.cap.label') }}</strong
            ><small class="muted">{{ t('setup.cap.hint', { n: plan }) }}</small></span
          >
        </label>
      </fieldset>

      <ToggleSwitch
        v-show="show('access')"
        v-model="announceArrivals"
        plain
        row-class="tile line"
        row-testid="setup-arrivals-row"
        :label="t('setup.arrivals')"
        :hint="t('setup.arrivals.hint')"
        data-testid="setup-arrivals"
      />
      <ToggleSwitch
        v-show="show('access')"
        v-model="announcePublish"
        plain
        row-class="tile line"
        row-testid="setup-publish-row"
        :label="t('setup.publish')"
        :hint="t('setup.publish.hint')"
        data-testid="setup-publish"
      />
    </div>

    <section v-if="step === 'review'" class="tile" data-testid="setup-review">
      <h3>{{ t('setup.review.title') }}</h3>
      <dl class="review">
        <dt>{{ t('setup.name') }}</dt>
        <dd data-testid="review-title">{{ title.trim() || t('setup.fallbackTitle') }}</dd>
        <dt>{{ t('setup.review.format') }}</dt>
        <dd data-testid="review-format">{{ tpl?.name ?? templateId }}</dd>
        <dt>{{ t('setup.review.votes') }}</dt>
        <dd data-testid="review-votes">
          {{
            votingOn
              ? voteStyle === 'updown'
                ? t('options.voteStyle.updown')
                : t('setup.review.votesPer', { n: voteLimit })
              : t('setup.review.votesOff')
          }}
        </dd>
        <dt>{{ t('setup.cap.label') }}</dt>
        <dd data-testid="review-cap">{{ cap }}</dd>
        <dt>{{ t('setup.review.passcode') }}</dt>
        <dd data-testid="review-passcode">
          {{ withPasscode && passcode ? t('setup.review.yes') : t('setup.review.no') }}
        </dd>
      </dl>
    </section>
    <ConfirmDialog
      v-model:open="confirmOpen"
      danger
      confirm-icon="lucide:unlock"
      :title="t('setup.passcode.noneTitle')"
      :message="t('setup.passcode.noneMsg')"
      :confirm-label="t('setup.passcode.noneOk')"
      @confirm="emit('submit', result())"
    />
    <!-- In the advanced stepper the page owns the one action bar (Back, Next, Create), linked to this form by id. -->
    <Button variant="primary" v-if="!step" class="go" type="submit" data-testid="setup-submit">
      <Icon name="lucide:rocket" /> {{ submitLabel }}
    </Button>
  </form>
</template>

<style scoped>
.setup {
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
} /* a flex column, not a grid: the primary button can stick to the bottom on phones (a grid item sticks only inside its own row) */
.block {
  display: grid;
  gap: 0.8rem;
}
h3 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: var(--fs-xl);
}
.n {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--f-body);
  font-size: var(--fs-sm);
  font-weight: 800;
}
/* The primary action sticks to the bottom of the screen at every width while the form scrolls: a long form never hides it (change create-actions-visible). */
.go {
  position: sticky;
  bottom: calc(var(--sp-3) + env(safe-area-inset-bottom));
  z-index: 5;
  align-self: flex-end;
  min-height: 3rem;
  padding: 0.8rem 1.5rem;
  font-size: var(--fs-md);
  box-shadow:
    var(--shadow-2),
    0 -0.5rem 0.75rem 0.5rem color-mix(in oklab, var(--bg) 85%, transparent);
}
/* Phones: full width in the thumb zone. */
@media (max-width: 480px) {
  /* The sticky button is clamped to the form top while the form is below the fold: this room keeps it off the first field (target size, change creation-team-first). */
  .setup::before {
    content: '';
  } /* an empty flex item: its gap moves the first field below the button, padding would not (sticky clamps to the content box) */
  .go {
    align-self: stretch;
    justify-content: center;
    font-size: var(--fs-lg);
  }
}
.review {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.3rem 1rem;
  margin: 0;
}
.review dd {
  margin: 0;
  font-weight: var(--fw-semi);
}
.pass {
  display: grid;
  gap: 0.35rem;
}
.adv {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: 1rem;
  align-items: start;
}
/* Each group is a bounded tile, not a full-width strip (change ui-coherence-pass). */
.tile {
  display: grid;
  gap: 0.7rem;
  min-width: 0;
  margin: 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
}
.tile > legend,
.tile > summary {
  padding: 0 0.3rem;
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  cursor: pointer;
}
.line > span {
  display: grid;
  gap: 0.15rem;
}
.votable summary {
  cursor: pointer;
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
.num {
  width: 5rem;
  flex: none;
}
.opt {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  cursor: pointer;
}
.opt span {
  display: grid;
  gap: 0.1rem;
}
.opt input {
  margin-top: 0.3rem;
}
</style>
