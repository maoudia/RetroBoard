<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// The estimation form of the creation page (`/new?kind=poker`, change poker-in-retroboard, S3; first the start page of change scrum-poker, look from
// poker-design-v2, K10): the deck, the theme, the passcode, one button. No account, no name yet: the room asks for the name.
import {
  DEFAULT_PRESET,
  decksOf,
  type DeckLook,
  presetCards,
  presetOfId,
  scaleOf,
  specialsOf,
} from '@retroboard/application'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { DEFAULT_VELOCITY, formatInvite, type Velocity } from '@retroboard/domain'
import { isNumericDeck, setVelocity, velocityOf } from '~/poker/velocity'
import DeckBuilder from '~/components/poker/DeckBuilder.vue'
import DeckGallery from '~/components/poker/DeckGallery.vue'
import DeckSheet from '~/components/poker/DeckSheet.vue'
import PokerStep from '~/components/poker/PokerStep.vue'
import VelocityField from '~/components/poker/VelocityField.vue'
import { toggleSpecial } from '~/poker/deck-draft'
import { type DeckChoice, presetChoices } from '~/poker/gallery'
import { usePlainCards } from '~/poker/plain'
import { pt } from '~/poker/strings'
import type { PokerInit } from '~/poker/init'
import { NUDGE_KEY } from '~/utils/sync-nudge'

/** The deck of the room: a family, a deck of the team, or the one made in the builder (its cards, look and name). */
const BUILT = 'built'
const teams = useTeamStore()
const cards = ref<readonly string[]>(presetCards(DEFAULT_PRESET))
const look = ref<DeckLook>(presetOfId(DEFAULT_PRESET).look)
const deckName = ref('')
const chosenId = ref<string>(DEFAULT_PRESET)
const building = ref(false)
const sheet = ref(false)
const saved = computed<DeckChoice[]>(() =>
  decksOf(teams.ws, teams.current?.id ?? '').map((d) => ({
    id: d.id,
    name: d.name,
    purpose: pt('poker.gallery.team'),
    cards: d.cards,
    look: d.look,
    team: true,
  })),
)
const choices = computed<DeckChoice[]>(() => [
  ...presetChoices(),
  ...saved.value,
  ...(chosenId.value === BUILT
    ? [
        {
          id: BUILT,
          name: deckName.value || pt('poker.gallery.yours'),
          purpose: '',
          cards: cards.value,
          look: look.value,
        },
      ]
    : []),
])
const builtChosen = computed(() => chosenId.value === BUILT)
/** What the builder opens on: the deck on screen, its scale and its special cards apart. */
const draft = computed(() => ({
  name: builtChosen.value ? deckName.value : '',
  look: look.value,
  scale: scaleOf(cards.value),
  specials: specialsOf(cards.value),
}))
const announce = useLiveAnnouncer()
const { plain, set: setPlain } = usePlainCards()
function choose(c: DeckChoice) {
  chosenId.value = c.id
  cards.value = c.cards
  look.value = c.look
  deckName.value = c.team ? c.name : ''
  announce.polite(pt('poker.gallery.chosen', { name: c.name, n: c.cards.length }))
}
/** The deck the moderator made or changed is a deck of its own: it is not saved unless asked. */
function useBuilt(deck: { cards: string[]; look: DeckLook; name: string }) {
  chosenId.value = BUILT
  cards.value = deck.cards
  look.value = deck.look
  deckName.value = deck.name
}
function toggle(token: string) {
  const next = toggleSpecial(
    { name: '', look: look.value, scale: scaleOf(cards.value), specials: specialsOf(cards.value) },
    token,
  )
  if (chosenId.value !== BUILT) deckName.value = ''
  chosenId.value = BUILT
  cards.value = [...next.scale, ...next.specials]
}
// A team that has a default deck starts on it.
onMounted(() => {
  const id = teams.current ? teams.defaultsOf(teams.current.id)?.pokerDeck : undefined
  const found = id ? choices.value.find((c) => c.id === id) : undefined
  if (found) choose(found)
})
// The avatar of the bar is the profile of this browser, as on every page.
onMounted(() => useIdentityStore().load())

/** A protected room: the passcode is made here, kept in this browser's vault and shown once to the moderator; it is never in the link. */
const protect = ref(false)
const passcode = ref('')
watch(protect, (on) => {
  if (!on) passcode.value = ''
})
const { $ports } = useNuxtApp()
/** The room's theme: the picker previews it here, it is written into the room by the moderator (task 1.3). It starts from the theme this device shows (its default or the season's). */
const theme = useThemeStore()
/** In Studio until a mood is chosen here, as the page of a retro (change visual-quality-100). */
const picked = ref(false)
function pickTheme(id: string) {
  picked.value = true
  void theme.use(id, false)
}
const settings = useSettingsStore()
const { t } = useT()
/** "Everyone moderates" (advanced): off by default for a room. */
const everyone = ref(false)
/** The team's velocity, the room's starting value; changed here it is remembered by the team (change poker-team-velocity). */
const velocity = ref<Velocity>(teams.current ? velocityOf(teams.ws, teams.current.id) : DEFAULT_VELOCITY)

/** A room is made here, in the browser: its id, its key and the moderator secret never leave this tab except in the link. */
const confirmOpen = ref(false)
/** An emptied passcode field is an informed choice: the room is open to whoever holds the link (the board's wording). */
function submit() {
  if (protect.value && !passcode.value.trim()) {
    confirmOpen.value = true
    return
  }
  void start()
}
async function start() {
  const part = () => toBase64Url(randomBytes(16))
  const long = () => toBase64Url(randomBytes(32))
  // A new poker room has 256-bit secrets in a `q=` link and hybrid round keys for the sealed cards.
  const ring = {
    roomId: part(),
    roomKey: long(),
    facilitatorSecret: long(),
    pq: true as const,
    ...(protect.value && passcode.value.trim() ? { passcode: true } : {}),
  }
  // The room page reads the passcode from the sealed device vault, never from a hand-off in the clear.
  if (ring.passcode) {
    try {
      await $ports.vault.set(ring.roomId, passcode.value)
    } catch {
      /* the room page will ask for it */
    }
  }
  // The deck waits in this tab for the room page: the moderator writes it into the room before the first round.
  // The hand-off of the board creation flow (`retroboard:init:<roomId>`): the room page reads what to write into the room, once it has opened.
  // The room belongs to the current team, like a board (the team's project stays for a later task).
  try {
    const team = useTeamStore()
    const teamId = team.ensureTeam().id
    team.assign(ring.roomId, teamId, null)
    if (chosenId.value !== BUILT) team.remember(teamId, { pokerDeck: chosenId.value })
    team.update((w) => setVelocity(w, teamId, velocity.value))
  } catch {
    /* a browser without a workspace lists it unassigned */
  }
  const init: PokerInit = {
    kind: 'poker',
    deck: [...cards.value],
    themeId: theme.themeId,
    look: look.value,
    ...(deckName.value ? { deckName: deckName.value } : {}),
    ...(everyone.value ? { everyone: true } : {}),
    velocity: velocity.value,
  }
  try {
    sessionStorage.setItem(`retroboard:init:${ring.roomId}`, JSON.stringify(init))
  } catch {
    /* the room starts with the default deck */
  }
  // This tab made the room: the sync nudge may follow it, as it follows a board (task 8.2).
  try {
    sessionStorage.setItem(`${NUDGE_KEY}:${ring.roomId}`, '1')
  } catch {
    /* no nudge */
  }
  void navigateTo({ path: '/poker/room', hash: `#${formatInvite(ring, 'facilitator')}` })
}
</script>

<template>
  <div class="poker-start" data-testid="poker-start">
    <BrandSky v-if="!picked" />
    <PokerStep wide @submit="submit">
      <h1>{{ pt('poker.start.title') }} <BetaTag /></h1>
      <KindSwitch kind="poker" />
      <p class="lead">{{ pt('poker.start.lead') }}</p>

      <section class="card deck-panel" data-testid="poker-deck-panel">
        <DeckGallery
          :choices="choices"
          :chosen-id="chosenId"
          :cards="cards"
          @choose="choose"
          @make="building = true"
          @all="sheet = true"
          @toggle="toggle"
        />
      </section>

      <section class="theme" data-testid="poker-theme">
        <h2>{{ pt('poker.theme.title') }}</h2>
        <ThemePicker :model-value="theme.themeId" @update:model-value="pickTheme" />
        <ToggleSwitch
          v-if="settings.s.uiMode === 'advanced'"
          plain
          :label="t('setup.ambient')"
          :hint="t('setup.ambient.hint')"
          :model-value="settings.s.ambient"
          data-testid="setup-ambient"
          @update:model-value="(on: boolean) => settings.patch({ ambient: on })"
        />
      </section>

      <ToggleSwitch
        :model-value="plain"
        plain
        data-testid="poker-plain"
        :label="pt('poker.plain.toggle')"
        @update:model-value="setPlain"
      />

      <ToggleSwitch
        v-if="settings.s.uiMode === 'advanced'"
        v-model="everyone"
        plain
        data-testid="poker-start-everyone"
        :label="pt('poker.roles.everyone')"
      />

      <VelocityField v-model="velocity" :numeric="isNumericDeck(cards)" />

      <ToggleSwitch v-model="protect" plain data-testid="poker-protect" :label="pt('poker.passcode.toggle')" />
      <PasscodeField v-if="protect" v-model="passcode" :advanced="settings.s.uiMode === 'advanced'" />

      <p class="private">{{ pt('poker.start.private') }}</p>

      <template #foot>
        <Button variant="primary" type="submit" class="primary" data-testid="poker-start-action">
          <Icon name="lucide:play" /> {{ pt('poker.start.action') }}
        </Button>
      </template>
    </PokerStep>
    <DeckBuilder v-model:open="building" :initial="draft" @use="useBuilt" />
    <DeckSheet v-model:open="sheet" :choices="choices" :chosen-id="chosenId" can-choose @use="choose($event)" />
    <ConfirmDialog
      v-model:open="confirmOpen"
      danger
      confirm-icon="lucide:unlock"
      :title="t('setup.passcode.noneTitle')"
      :message="t('setup.passcode.noneMsg')"
      :confirm-label="t('setup.passcode.noneOk')"
      @confirm="start"
    />
  </div>
</template>

<style scoped>
.deck-panel {
  padding: var(--sp-4);
}
.theme {
  display: grid;
  gap: var(--sp-3);
}
.theme h2 {
  margin: 0;
  font-size: var(--fs-lg);
}
h1 {
  margin: 0;
  font-size: var(--fs-3xl);
  line-height: 1.1;
}
.lead {
  margin: 0;
  font-size: var(--fs-lg);
}
.private {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
</style>
