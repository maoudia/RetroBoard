<script setup lang="ts">
// The estimation form of the creation page (`/new?kind=poker`, change poker-in-retroboard, S3; first the start page of change scrum-poker, look from
// poker-design-v2, K10): the deck, the theme, the passcode, one button. No account, no name yet: the room asks for the name.
import {
  DEFAULT_PRESET,
  type DeckLook,
  PRESETS,
  type PresetId,
  presetCards,
  presetOfId,
  scaleOf,
  specialsOf,
} from '@retroboard/application'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { formatInvite } from '@retroboard/domain'
import DeckBuilder from '~/components/poker/DeckBuilder.vue'
import PokerStep from '~/components/poker/PokerStep.vue'
import { pt } from '~/poker/strings'
import type { PokerInit } from '~/poker/init'

/** The deck of the room: a family, or the one made in the builder (its cards, look and name). */
const cards = ref<readonly string[]>(presetCards(DEFAULT_PRESET))
const look = ref<DeckLook>(presetOfId(DEFAULT_PRESET).look)
const deckName = ref('')
const custom = ref(false)
const building = ref(false)
/** The preset chip that is lit: the last one picked, or none when the deck was made by hand. */
const picked = ref<PresetId>(DEFAULT_PRESET)
const chosen = computed<PresetId | 'custom'>(() => (custom.value ? 'custom' : picked.value))
/** What the builder opens on: the deck on screen, its scale and its special cards apart. */
const draft = computed(() => {
  const scale = scaleOf(cards.value)
  return { name: deckName.value, look: look.value, scale, specials: specialsOf(cards.value) } as const
})
// The avatar of the bar is the profile of this browser, as on every page.
onMounted(() => useIdentityStore().load())

const label = (id: PresetId) => pt(`poker.deck.${id}` as const)
function pickPreset(id: PresetId) {
  picked.value = id
  custom.value = false
  cards.value = presetCards(id)
  look.value = presetOfId(id).look
  deckName.value = ''
}
function useBuilt(deck: { cards: string[]; look: DeckLook; name: string }) {
  custom.value = true
  cards.value = deck.cards
  look.value = deck.look
  deckName.value = deck.name
}

/** A protected room: the passcode is made here, kept in this browser's vault and shown once to the moderator; it is never in the link. */
const protect = ref(false)
const passcode = ref('')
watch(protect, (on) => {
  if (!on) passcode.value = ''
})
const { $ports } = useNuxtApp()
/** The room's theme: the picker previews it here, it is written into the room by the moderator (task 1.3). It starts from the theme this device shows (its default or the season's). */
const theme = useThemeStore()
const themeOpen = ref(false)
const settings = useSettingsStore()
const { t } = useT()
/** "Everyone moderates" (advanced): off by default for a room. */
const everyone = ref(false)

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
    team.assign(ring.roomId, team.ensureTeam().id, null)
  } catch {
    /* a browser without a workspace lists it unassigned */
  }
  const init: PokerInit = {
    kind: 'poker',
    deck: [...cards.value],
    themeId: theme.themeId,
    ...(custom.value ? { look: look.value, ...(deckName.value ? { deckName: deckName.value } : {}) } : {}),
    ...(everyone.value ? { everyone: true } : {}),
  }
  try {
    sessionStorage.setItem(`retroboard:init:${ring.roomId}`, JSON.stringify(init))
  } catch {
    /* the room starts with the default deck */
  }
  void navigateTo({ path: '/poker/room', hash: `#${formatInvite(ring, 'facilitator')}` })
}
</script>

<template>
  <div class="poker-start" data-testid="poker-start">
    <PokerStep @submit="submit">
      <h1>{{ pt('poker.start.title') }} <BetaTag /></h1>
      <KindSwitch kind="poker" />
      <p class="lead">{{ pt('poker.start.lead') }}</p>

      <fieldset class="decks">
        <legend class="sr-only">{{ pt('poker.deck.legend') }}</legend>
        <div class="chips">
          <label v-for="p in PRESETS" :key="p.id" class="chip">
            <input
              type="radio"
              name="poker-deck"
              :checked="chosen === p.id"
              :data-testid="`poker-deck-${p.id}`"
              @change="pickPreset(p.id)"
            />
            {{ label(p.id) }}
          </label>
          <label v-if="custom" class="chip">
            <input type="radio" name="poker-deck" checked data-testid="poker-deck-built" />
            {{ deckName || pt('poker.builder.namePlaceholder') }}
          </label>
          <button type="button" class="btn" data-testid="poker-deck-make" @click="building = true">
            <Icon name="lucide:plus" /> {{ pt(custom ? 'poker.builder.edit' : 'poker.builder.make') }}
          </button>
        </div>
        <ul class="round-chips" :aria-label="pt('poker.deck.cards')" data-testid="poker-deck-cards">
          <li v-for="card in cards" :key="card" class="round-chip">{{ card }}</li>
        </ul>
      </fieldset>

      <div class="theme" data-testid="poker-theme">
        <button
          type="button"
          class="btn"
          :aria-expanded="themeOpen"
          data-testid="poker-theme-toggle"
          @click="themeOpen = !themeOpen"
        >
          <Icon name="lucide:palette" /> {{ pt('poker.theme.title') }}
        </button>
        <ThemePicker v-if="themeOpen" :model-value="theme.themeId" @update:model-value="theme.use($event, false)" />
      </div>

      <ToggleSwitch
        v-if="settings.s.uiMode === 'advanced'"
        v-model="everyone"
        plain
        data-testid="poker-start-everyone"
        :label="pt('poker.roles.everyone')"
      />

      <ToggleSwitch v-model="protect" plain data-testid="poker-protect" :label="pt('poker.passcode.toggle')" />
      <PasscodeField v-if="protect" v-model="passcode" :advanced="settings.s.uiMode === 'advanced'" />

      <p class="private">{{ pt('poker.start.private') }}</p>

      <template #foot>
        <button type="submit" class="btn btn-primary primary" data-testid="poker-start-action">
          <Icon name="lucide:play" /> {{ pt('poker.start.action') }}
        </button>
      </template>
    </PokerStep>
    <DeckBuilder v-model:open="building" :initial="draft" @use="useBuilt" />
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
.theme {
  display: grid;
  gap: var(--sp-3);
  justify-items: start;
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
.protect {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: 44px;
  font-size: var(--fs-sm);
}
.code {
  display: grid;
  gap: var(--sp-1);
}
.line {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.mono {
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.private {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.decks {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
  display: grid;
  gap: var(--sp-3);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.chip {
  min-block-size: 44px;
}
.round-chips {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.round-chip {
  display: grid;
  place-items: center;
  min-width: 2.5rem;
  height: 2.5rem;
  padding: 0 var(--sp-2);
  border: 2px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
