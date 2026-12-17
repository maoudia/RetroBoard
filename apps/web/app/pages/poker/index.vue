<script setup lang="ts">
// Scrum Poker start page (change scrum-poker, beta; look from change poker-design-v2, K10): in every build, a lazy route so the landing page pays nothing
// for it. One decision, the deck, then one button. No account, no name yet: the room asks for the name.
import { readablePasscode, type DeckError, DEFAULT_PRESET, parseCustomDeck, PRESETS, type PresetId, presetCards } from '@retroboard/application'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { formatInvite } from '@retroboard/domain'
import { secureRandomInt } from '~/utils/random'
import PokerStep from '~/components/poker/PokerStep.vue'
import { pt } from '~/poker/strings'

// Kept out of every index whatever the switch says, as before the launch: the public page of the product is task 7.1 of the change.
useHead({ title: computed(() => pt('poker.pageTitle')), meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

/** The cards as typed: a preset fills them, and they are the one source of the deck. The field shows only for Custom. */
const typed = ref(presetCards(DEFAULT_PRESET).join(', '))
const custom = ref(false)
const field = ref<HTMLInputElement | null>(null)
const deck = computed(() => parseCustomDeck(typed.value))
/** The preset chip that is lit: the last one picked, or Custom. */
const picked = ref<PresetId>(DEFAULT_PRESET)
const chosen = computed<PresetId | 'custom'>(() => (custom.value ? 'custom' : picked.value))
const problem = computed(() => (deck.value.ok ? '' : pt(`poker.deck.error.${deck.value.error}` as `poker.deck.error.${DeckError}`)))
// The avatar of the bar is the profile of this browser, as on every page.
onMounted(() => useIdentityStore().load())

const label = (id: PresetId) => pt(`poker.deck.${id}` as const)
function pickPreset(id: PresetId) { picked.value = id; custom.value = false; typed.value = presetCards(id).join(', ') }
async function pickCustom() { custom.value = true; await nextTick(); field.value?.focus() }

/** A protected room: the passcode is made here, kept in this browser's vault and shown once to the moderator; it is never in the link. */
const protect = ref(false)
const passcode = ref('')
watch(protect, (on) => { passcode.value = on ? readablePasscode(secureRandomInt) : '' })
const { $ports } = useNuxtApp()
/** The room's theme: the picker previews it here, it is written into the room by the moderator (task 1.3). It starts from the theme this device shows (its default or the season's). */
const theme = useThemeStore()
const themeOpen = ref(false)

/** A room is made here, in the browser: its id, its key and the moderator secret never leave this tab except in the link. */
async function start() {
  if (!deck.value.ok) return
  const part = () => toBase64Url(randomBytes(16))
  const long = () => toBase64Url(randomBytes(32))
  // A new poker room has 256-bit secrets in a `q=` link and hybrid round keys for the sealed cards.
  const ring = { roomId: part(), roomKey: long(), facilitatorSecret: long(), pq: true as const, ...(protect.value && passcode.value ? { passcode: true } : {}) }
  // The room page reads the passcode from the sealed device vault, never from a hand-off in the clear.
  if (ring.passcode) { try { await $ports.vault.set(ring.roomId, passcode.value) } catch { /* the room page will ask for it */ } }
  // The deck waits in this tab for the room page: the moderator writes it into the room before the first round.
  try { sessionStorage.setItem(`retroboard:poker:deck:${ring.roomId}`, JSON.stringify(deck.value.cards)) } catch { /* the room starts with the default deck */ }
  try { sessionStorage.setItem(`retroboard:poker:theme:${ring.roomId}`, theme.themeId) } catch { /* the room keeps the default theme */ }
  void navigateTo({ path: '/poker/room', hash: `#${formatInvite(ring, 'facilitator')}` })
}
</script>

<template>
  <main id="main" class="poker-start" data-testid="poker-start">
    <PokerStep @submit="start">
      <h1>{{ pt('poker.start.title') }} <BetaTag /></h1>
      <p class="lead">{{ pt('poker.start.lead') }}</p>

      <fieldset class="decks">
        <legend class="sr-only">{{ pt('poker.deck.legend') }}</legend>
        <div class="chips">
          <label v-for="p in PRESETS" :key="p.id" class="chip">
            <input type="radio" name="poker-deck" :checked="chosen === p.id" :data-testid="`poker-deck-${p.id}`" @change="pickPreset(p.id)">
            {{ label(p.id) }}
          </label>
          <label class="chip">
            <input type="radio" name="poker-deck" :checked="chosen === 'custom'" data-testid="poker-deck-custom" @change="pickCustom">
            {{ pt('poker.deck.custom') }}
          </label>
        </div>
        <ul v-if="deck.ok" class="round-chips" :aria-label="pt('poker.deck.cards')" data-testid="poker-deck-cards">
          <li v-for="card in deck.cards" :key="card" class="round-chip">{{ card }}</li>
        </ul>
        <template v-if="custom">
          <label class="typed" for="poker-cards">{{ pt('poker.deck.typed') }}</label>
          <input
            id="poker-cards" ref="field" v-model="typed" class="field" type="text" autocomplete="off" spellcheck="false" :placeholder="pt('poker.deck.placeholder')"
            :aria-invalid="!deck.ok" :aria-describedby="deck.ok ? undefined : 'poker-deck-problem'" data-testid="poker-cards">
          <p v-if="problem" id="poker-deck-problem" class="problem" role="alert" data-testid="poker-deck-problem">{{ problem }}</p>
        </template>
      </fieldset>

      <div class="theme" data-testid="poker-theme">
        <button type="button" class="btn" :aria-expanded="themeOpen" data-testid="poker-theme-toggle" @click="themeOpen = !themeOpen"><Icon name="lucide:palette" /> {{ pt('poker.theme.title') }}</button>
        <ThemePicker v-if="themeOpen" :model-value="theme.themeId" @update:model-value="theme.use($event, false)" />
      </div>

      <ToggleSwitch v-model="protect" plain data-testid="poker-protect" :label="pt('poker.passcode.toggle')" />
      <div v-if="protect" class="code">
        <p class="line">{{ pt('poker.passcode.hint') }}</p>
        <p class="line">{{ pt('poker.passcode.value') }} <strong class="mono" data-testid="poker-passcode-value">{{ passcode }}</strong></p>
      </div>

      <p class="private">{{ pt('poker.start.private') }}</p>

      <template #foot>
        <button type="submit" class="btn btn-primary primary" :disabled="!deck.ok" data-testid="poker-start-action">
          <Icon name="lucide:play" /> {{ pt('poker.start.action') }}
        </button>
      </template>
    </PokerStep>
  </main>
</template>

<style scoped>
.theme { display: grid; gap: var(--sp-3); justify-items: start; }
h1 { margin: 0; font-size: var(--fs-3xl); line-height: 1.1; }
.lead { margin: 0; font-size: var(--fs-lg); }
.protect { display: flex; align-items: center; gap: var(--sp-2); min-block-size: 44px; font-size: var(--fs-sm); }
.code { display: grid; gap: var(--sp-1); }
.line { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
.mono { font-variant-numeric: tabular-nums; color: var(--text); }
.private { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
.decks { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; gap: var(--sp-3); }
.chips { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.chip { min-block-size: 44px; }
.typed { font-size: var(--fs-sm); color: var(--muted); }
.problem { margin: 0; font-size: var(--fs-sm); color: var(--danger); }
.round-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.round-chip { display: grid; place-items: center; min-width: 2.5rem; height: 2.5rem; padding: 0 var(--sp-2); border: 2px solid var(--border); border-radius: 999px; background: var(--surface); font-weight: 700; font-variant-numeric: tabular-nums; }
</style>
