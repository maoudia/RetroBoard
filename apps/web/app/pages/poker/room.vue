<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// Scrum Poker room (change scrum-poker, ADR-0042, beta; look and layout from change poker-design-v2): one tab creates it, others join by the link,
// cards stay sealed until Reveal. A phone shows a bar, a middle region (the table, then the results) and a dock (the hand, or the next steps):
// the page does not scroll, only the middle region may.
import {
  buildPokerSession,
  presetOf,
  resolvePokerShortcut,
  resolveShortcut,
  presetOfId,
  secondsLeft,
} from '@retroboard/application'
import {
  formatInvite,
  isValidDeck,
  type KeyRing,
  parseInvite,
  participantRing,
  suggestThemeForDate,
  type Velocity,
} from '@retroboard/domain'
import { issueLink } from '@retroboard/exporters'
import PokerBar from '~/components/poker/PokerBar.vue'
import PokerDeckSwitch from '~/components/poker/PokerDeckSwitch.vue'
import PokerDock from '~/components/poker/PokerDock.vue'
import PokerHand from '~/components/poker/PokerHand.vue'
import PokerFromRetro from '~/components/poker/PokerFromRetro.vue'
import PokerToRetro from '~/components/poker/PokerToRetro.vue'
import PokerImport, { type ImportRequest } from '~/components/poker/PokerImport.vue'
import PokerStories from '~/components/poker/PokerStories.vue'
import { createLocalSealer } from '~/adapters/device-key'
import { createSealedStorage } from '~/adapters/sealed-storage'
import { pokerLibraryEntry } from '~/poker/library'
import { keepModeratorLink } from '~/poker/moderator-link'
import { keyboardOwner } from '~/composables/useShortcuts'
import { dayOf } from '~/utils/file-kind'
import { raiseAttention } from '~/utils/attention-bus'
import { chime } from '~/utils/sound'
import type { PokerExportSource } from '~/utils/poker-export'
import PokerSummary from '~/components/poker/PokerSummary.vue'
import PokerRoles from '~/components/poker/PokerRoles.vue'
import PokerResults from '~/components/poker/PokerResults.vue'
import PokerTable from '~/components/poker/PokerTable.vue'
import PokerThrows from '~/components/poker/PokerThrows.vue'
import { CARD_STYLE } from '~/poker/card-style'
import { PokerClient, type PokerView } from '~/poker/client'
import { announceOf, clockOf, dockOf, hintOf, primaryOf, type Say, statusOf } from '~/poker/room-view'
import { planStories } from '~/poker/import'
import { pt } from '~/poker/strings'
import { isNumericDeck, setVelocity as rememberVelocity } from '~/poker/velocity'
import { readPokerInit } from '~/poker/init'

// A room is never indexed, whatever the indexing switch says (and `/poker/room` is a private prefix of the shell and of the Worker).
useHead({ title: computed(() => pt('poker.pageTitle')), meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

/** From 600 px the table is an oval with the round and its primary action in the middle; from 1024 px the results (or a quiet round panel) sit beside it. */
const layout = useLayoutStore()
const oval = computed(
  () => layout.cls !== 'phone' && (!import.meta.client || CSS.supports('width', 'calc(cos(45deg) * 1px)')),
)
const beside = computed(() => layout.cls === 'desktop' || layout.cls === 'wall')
const ring = ref<KeyRing | null>(null)
const badLink = ref(false)
const name = ref('')
const joined = ref(false)
const view = shallowRef<PokerView | null>(null)
/** The participant link: it lives here and in the invite sheet, never in the page. */
const shareUrl = ref('')
const inviteOpen = ref(false)
/** The control that opened the sheet gets the focus back when it closes (a button is not always focused by a press, Safari). */
let opener: HTMLElement | null = null
let client: PokerClient | null = null
const { $ports } = useNuxtApp()
/** A protected room: the passcode is in memory only, fetched from the sealed device vault, or typed once and kept there. */
const passcode = ref<string | null>(null)
const wrongCode = ref(false)
const needsCode = computed(() => !!ring.value?.passcode && joined.value && passcode.value === null)
const rolesOpen = ref(false)
const deckOpen = ref(false)
/** The moderator's velocity goes to the room, and to the room's team so the next room starts from it (change poker-team-velocity). */
function setVelocity(v: Velocity) {
  client?.setVelocity(v)
  const team = useTeamStore()
  const id = team.ws.boards[ring.value!.roomId]?.teamId
  if (id) team.update((w) => rememberVelocity(w, id, v))
}
const storiesOpen = ref(false)
const summaryOpen = ref(false)
const importOpen = ref(false)
const retroOpen = ref(false)
const backOpen = ref(false)
/** The emoji in the air: each stays a couple of seconds (task 5.2), at most a handful at once. */
const flying = ref<{ id: number; name: string; emoji: string }[]>([])
let flown = 0
function fly(t: { name: string; emoji: string }) {
  const id = ++flown
  flying.value = [...flying.value.slice(-4), { id, ...t }]
  setTimeout(() => {
    flying.value = flying.value.filter((f) => f.id !== id)
  }, 1_800)
}
/** The Export dialog (task 4.2) loads the first time it is asked for: the exporters stay out of the room's first load. */
const ui = useUiStore()
const exportMounted = ref(false)
// The profile's "save a file" opens the same dialog from outside the page (task 8.1).
watch(
  () => ui.dialog,
  (d) => {
    if (d === 'export') exportMounted.value = true
  },
)
function openExport() {
  exportMounted.value = true
  ui.open('export')
}
/** What the dialog exports: the session built on this device when asked, with a card by person only when the person turned that on. */
const exportSource = computed<PokerExportSource>(() => ({
  title: pt('poker.library.title', {
    date: new Date().toLocaleDateString(useT().locale.value, { day: 'numeric', month: 'short' }),
  }),
  field: view.value?.estimateField ?? 'Story Points',
  build: (voters) =>
    buildPokerSession(
      client!.sessionInput(
        pt('poker.library.title', {
          date: new Date().toLocaleDateString(useT().locale.value, { day: 'numeric', month: 'short' }),
        }),
        dayOf(new Date()),
      ),
      { voters },
    ),
}))
/** The keys of the table (change poker-in-retroboard 6.4): the board's own `s`, `e`, `?` and Shift+p, and the moderator's `r`, `n` and `v`; a key that starts a card stays the hand's. */
function onKey(e: KeyboardEvent) {
  if (!live.value) return
  // A chosen card keeps the focus on its radio: that is not a field to type in, the keys of the table stay on.
  const radio = e.target instanceof HTMLInputElement && e.target.type === 'radio'
  const owner = radio ? { typing: false, onControl: false } : keyboardOwner(e.target)
  const input = {
    key: e.key,
    code: e.code,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    altKey: e.altKey,
    shiftKey: e.shiftKey,
    isComposing: e.isComposing,
    altGraph: e.getModifierState('AltGraph'),
  }
  const ctx = {
    enabled: useSettingsStore().s.shortcuts,
    ...owner,
    dialogOpen: ui.dialog !== null || !!document.querySelector('dialog[open]'),
    facilitator: false,
  }
  if (e.key === 'Escape' && ui.presenter && !ctx.dialogOpen) {
    ui.presenter = false
    return
  }
  const match = resolveShortcut(input, ctx)
  const run: Partial<Record<string, () => void>> = {
    'export.open': openExport,
    'share.open': () => openInvite(e),
    'help.open': () => ui.open('help'),
    'presenter.toggle': () => (ui.presenter = !ui.presenter),
  }
  // The board's `n` and `v` (a note, a vote) mean the table's next round and vote again here.
  const act = match ? run[match.id] : undefined
  if (!act) return pokerStep(resolvePokerShortcut(input, ctx, view.value!.deck), e)
  e.preventDefault()
  act()
}
/** `r` reveals, `n` opens the next round or story, `v` votes again: only where the button is, for whoever may press it. */
function pokerStep(id: ReturnType<typeof resolvePokerShortcut>, e: KeyboardEvent) {
  if (!id || !client) return
  if (id === 'poker.reveal' && action.value === 'reveal') client.reveal()
  else if (dock.value === 'revealed' && view.value?.moderator && id === 'poker.revote') client.nextRound(true)
  else if (dock.value === 'revealed' && view.value?.moderator && id === 'poker.next') {
    if (hasNextStory.value) client.nextStory()
    else client.nextRound()
  } else return
  e.preventDefault()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

const identity = useIdentityStore()

/** Values sealed for this tab; none where the browser refuses storage. */
const tabStore = (() => {
  try {
    return sessionStorage
  } catch {
    return undefined
  }
})()
const sealed =
  typeof indexedDB === 'undefined' || !tabStore ? undefined : createSealedStorage(createLocalSealer(), tabStore)
/** The full link of the room, the moderator key included for the moderator: the address bar only holds the participant link. */
const roomHash = ref('')
const router = useRouter()

onMounted(async () => {
  const link = await keepModeratorLink(location.hash, sealed)
  roomHash.value = link.hash
  if (link.shown !== location.hash) await router.replace({ hash: link.shown })
  const invite = parseInvite(link.hash)
  if (invite?.kind !== 'encrypted') {
    badLink.value = true
    return
  }
  ring.value = invite.ring
  // The link people share never carries the moderator secret.
  shareUrl.value = `${location.origin}/poker/room#${formatInvite(participantRing(invite.ring), 'participant')}`
  // The profile of this browser is the one of every page: a known name enters the room, an unknown one is asked by the dialog of the boards.
  identity.load()
  if (identity.name.trim()) {
    name.value = identity.name
    void join()
  } else ui.open('name')
})
const host = useJoinHostStore()
// A knock on the code opens the sheet, where the person is let in or refused.
watch(
  () => host.knocks.length,
  (n) => {
    if (n) inviteOpen.value = true
  },
)
// The room's theme is imposed on every seat (only light or dark stays personal); the device theme comes back when the person leaves.
const theme = useThemeStore()
const deviceSettings = useSettingsStore()
watch(
  () => view.value?.themeId ?? null,
  (id) => {
    void theme.use(id ?? deviceSettings.s.defaultTheme ?? suggestThemeForDate(new Date()).themeId, false)
  },
)
onBeforeUnmount(() => {
  roomTools.value = null
  useChatStore().close()
  client?.close()
  host.stop()
  void theme.use(deviceSettings.s.defaultTheme ?? suggestThemeForDate(new Date()).themeId, false)
})

// The name dialog saves the name of this browser (the profile, the boards): the room is entered with it, and asked again if it was closed empty.
watch(
  () => identity.name,
  (n) => {
    if (n.trim() && !joined.value && ring.value) {
      name.value = n
      void join()
    }
  },
)
watch(
  () => ui.dialog,
  (d) => {
    if (d !== 'name' && !joined.value && ring.value && !identity.name.trim()) ui.open('name')
  },
)

async function join() {
  joined.value = true
  if (ring.value!.passcode) {
    try {
      passcode.value = await $ports.vault.get(ring.value!.roomId)
    } catch {
      passcode.value = null
    }
    if (passcode.value === null) return
  }
  await startClient()
}

let seeded = false
async function startClient() {
  const who = name.value.trim()
  client?.close()
  const init = readPokerInit(tabStore, ring.value!.roomId)
  const deck = init && isValidDeck(init.deck) ? init.deck : undefined
  const themeId = init?.themeId
  // A family of the gallery brings its look with it.
  const preset = deck ? presetOf(deck) : null
  client = new PokerClient({
    ring: ring.value!,
    name: who,
    profile: identity.identity,
    deck,
    themeId,
    velocity: init?.velocity,
    everyone: init?.everyone,
    style: init?.look
      ? { look: init.look, ...(init.deckName ? { name: init.deckName } : {}) }
      : preset
        ? { look: presetOfId(preset).look }
        : undefined,
    onThrow: fly,
    sealed,
    channel: (signer, handlers) => $ports.pokerChannel(ring.value!, passcode.value ?? undefined, signer, handlers),
    onChange: (v) => {
      view.value = v
      roomTools.value = {
        snapshot: v.tools,
        links: v.links,
        status: v.net,
        canSteer: v.moderator,
        openFacilitation: v.everyone,
        marks: { played: v.played, estimates: v.stories.filter((x) => x.estimate !== null).length },
        send: (cmd) => client!.sendCommand(cmd),
        roomId: ring.value!.roomId,
        canManageRoles: v.manageRoles,
        sendRole: (change, key) => client!.sendRole(change, key),
        sendRename: (key, name) => client!.sendRename(key, name),
      }
      if (v.status === 'live') void listRoom(v)
      if (v.status === 'live' && v.moderator && init?.stories?.length && !seeded) {
        seeded = true
        client?.importStories(init.stories.join('\n'))
      }
      // A wrong remembered or typed passcode is forgotten, so the prompt is not skipped for ever.
      if (v.status === 'locked' && ring.value) {
        wrongCode.value = true
        passcode.value = null
        void $ports.vault.delete(ring.value.roomId)
        client?.close()
      }
    },
  })
  await client.start()
}

/** The moderator closed the room: the copy of this device is forgotten (the transport deletes the replica) and the page says so. */
watch(
  () => view.value?.closed || view.value?.removed,
  (closed) => {
    if (!closed) return
    client?.close()
    void useLibraryStore().forget(ring.value!.roomId, { deleteLocalCopy: true })
  },
)
/** The room is listed in the library (a created one on its own), with where it stands; written again when that, or the rounds played, changes. */
let listed = ''
async function listRoom(v: PokerView) {
  const key = `${v.phase}:${v.summary.rounds}`
  if (key === listed) return
  listed = key
  try {
    const library = useLibraryStore()
    const entry = pokerLibraryEntry({
      hash: roomHash.value,
      title: pt('poker.library.title', {
        date: new Date().toLocaleDateString(useT().locale.value, { day: 'numeric', month: 'short' }),
      }),
      phase: v.phase,
      now: Date.now(),
      known: library.get(ring.value!.roomId),
      saveJoined: useSettingsStore().s.saveJoinedBoards,
    })
    if (entry) await library.save(entry)
  } catch {
    /* a browser without a library keeps the room unlisted */
  }
}

async function unlock(code: string) {
  passcode.value = code
  wrongCode.value = false
  void $ports.vault.set(ring.value!.roomId, code)
  await startClient()
}

function openInvite(e: Event) {
  opener = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
  inviteOpen.value = true
}
watch(inviteOpen, async (open) => {
  if (open) return
  await nextTick()
  // The ghost seat goes when somebody joins: the bar's button takes the focus then.
  const target = opener?.isConnected ? opener : document.querySelector<HTMLElement>('[data-testid="poker-invite"]')
  target?.focus()
})

const say = (line: Say) => pt(line.key, line.params)
/** What a screen reader hears when the room changes: the voted count, the reveal with its figures, the new round. The shared polite region, once each. */
const announcer = useLiveAnnouncer()
watch(view, (now, before) => {
  const line = announceOf(before, now!, say)
  if (line) announcer.polite(say(line))
})
/** The hand returns with a short rise after a reveal (the next round), not when a person first sits down. */
const rise = ref(false)
const round = computed(() => view.value?.round ?? null)
/** The estimates the moderator kept, as the board will read them (task 7.3). */
const estimatesBack = computed(() =>
  view.value!.stories.flatMap((x) =>
    x.estimate === null ? [] : [{ title: x.key ? `${x.key} ${x.title}` : x.title, card: x.estimate }],
  ),
)
usePokerDurability(
  computed(() => ring.value?.roomId ?? ''),
  computed(() => round.value?.revealed),
  openExport,
)
// Every card of the room (the hand, the seats, the distribution) wears the look of the round on the table.
provide(
  CARD_STYLE,
  computed(() => ({ look: round.value?.look ?? 'plain', deck: round.value?.deck ?? [] })),
)
const live = computed(
  () =>
    !!view.value &&
    view.value.status !== 'board' &&
    view.value.status !== 'locked' &&
    !view.value.closed &&
    !view.value.removed,
)
/** The countdown of the open round: the clock ticks here, on this device, from the time the round opened (task 3.3). */
const now = ref(Date.now())
let ticker: ReturnType<typeof setInterval> | undefined
const left = computed(() => {
  const r = round.value
  return r && !r.revealed ? secondsLeft(r.at, r.countdown, now.value) : null
})
watch(
  () => left.value !== null,
  (on) => {
    clearInterval(ticker)
    if (on) {
      now.value = Date.now()
      ticker = setInterval(() => {
        now.value = Date.now()
      }, 250)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(ticker))
const status = computed(() => {
  const base = say(statusOf(view.value!)!)
  return left.value === null
    ? base
    : [base, pt('poker.countdown.left', { clock: clockOf(left.value) })].filter(Boolean).join(' · ')
})
const hint = computed(() => {
  const line = hintOf(view.value!, say)
  return line ? say(line) : ''
})
const dock = computed(() => (view.value ? dockOf(view.value) : 'none'))
watch(dock, (d) => {
  if (d === 'revealed') rise.value = true
})
// The reveal chime is the shared setting, off by default; the favicon dot says it too while the tab is hidden (6.4).
watch(
  () => round.value?.revealed,
  (now) => {
    if (!now) return
    if (useSettingsStore().s.sound) chime()
    raiseAttention([{ category: 'callback', at: Date.now() }])
  },
)
// A round opened and I have not voted: only a voter, the first time the round is seen.
watch(
  () => round.value?.n,
  (n) => {
    if (n === undefined || round.value?.revealed || !view.value?.voter || view.value.mine !== null) return
    raiseAttention([{ category: 'voting', at: Date.now() }])
  },
)
useAttention()
// Presenting: the page wears the presenter tokens, the bar slides away when the profile says so, and the room is told (the moderator's or anybody's, as on a board).
const roomBoard = useRoomBoard()
// Opening the moderator link while someone else moderates asks, once, before taking the role back (as on a board, task 6.3).
const { t } = useT()
const takeoverOpen = ref(false)
let takeoverAsked = false
const leadName = computed(() => view.value?.seats.find((x) => x.moderator)?.name || t('common.anonymous'))
watch(
  () => [view.value?.status, view.value?.moderator, view.value?.seats.some((x) => x.moderator)] as const,
  ([status, moderator, led]) => {
    if (takeoverAsked || status !== 'live' || moderator || !led || !ring.value?.facilitatorSecret) return
    takeoverAsked = true
    takeoverOpen.value = true
  },
)
const takeOver = () => roomBoard.myKey && client?.sendRole('role.claim', roomBoard.myKey)
const hideBar = computed(() => ui.presenter && useSettingsStore().s.presenterHideMenus)
watch(
  () => ui.presenter,
  (on) => {
    if (on) document.documentElement.dataset.presenter = ''
    else delete document.documentElement.dataset.presenter
    if (roomBoard.ready) roomBoard.commands.setPresenting(on)
  },
)
onBeforeUnmount(() => {
  if (ui.presenter) roomBoard.commands.setPresenting(false)
  ui.presenter = false
  delete document.documentElement.dataset.presenter
})
/** After the reveal the filled button is the likely next step: Next round when the room agrees, Vote again when it does not (K9). */
const primary = computed(() => primaryOf(view.value!.verdict, view.value!.special))
/** The list has a story after the selected one: the moderator's next step is that story. */
const hasNextStory = computed(() => {
  const list = view.value!.stories
  const at = list.findIndex((x) => x.current)
  return at !== -1 && at < list.length - 1
})
/** The key of the story on the table, as a link to its issue when the room has a Jira site. */
const storyLink = computed(() => {
  const s = view.value?.story
  return s?.key && view.value?.jiraSite ? issueLink(view.value.jiraSite, s.key) : null
})
/** The host the story links lead to, shown beside the key so a link to another site is visible (the moderator sets it). */
const storyHost = computed(() => (storyLink.value ? new URL(view.value!.jiraSite!).host : ''))
/** Nobody has played a card yet: the deck an import proposes is switched on by default. */
const fresh = computed(() => (view.value?.round?.voted ?? 0) === 0 && (view.value?.round?.n ?? 1) <= 1)
function importJira(request: ImportRequest) {
  const { site, field, deck } = request
  if (site !== undefined || field !== undefined || deck)
    client!.setJira({
      ...(site !== undefined ? { jiraSite: site } : {}),
      ...(field !== undefined ? { estimateField: field } : {}),
      ...(deck ? { deck } : {}),
    })
  client!.importIssues(planStories(request.plan, () => client!.newStoryId()))
  importOpen.value = false
  storiesOpen.value = true
}
const title = computed(() => pt(round.value?.revote ? 'poker.round.revote' : 'poker.round', { n: round.value?.n ?? 1 }))
const boardHref = computed(() => `/boards${roomHash.value}`)
/** The moderator's filled button while a round is open: Invite when alone and nobody has voted, Reveal as soon as a card is in. */
const action = computed<'invite' | 'reveal' | null>(() => {
  const v = view.value
  if (!v?.moderator || !round.value || round.value.revealed) return null
  // With auto-reveal and no countdown the room reveals by itself when the last card is in: a button would only be refused until then.
  if (round.value.voted > 0) return v.canReveal && !(v.autoReveal && round.value.countdown === 0) ? 'reveal' : null
  return v.seats.length <= 1 ? 'invite' : null
})
</script>

<template>
  <main id="main" class="room" :class="{ live }" data-testid="poker-room">
    <AmbientLayer />
    <NameDialog />
    <template v-if="live && view">
      <div>
        <PokerBar
          v-show="!hideBar"
          :title="title"
          :status="status"
          :state="view.status"
          invite
          :roles="view.steerer"
          stories
          :summary="view.played > 0"
          export
          chat
          activity
          deck
          timer
          participants
          @invite="openInvite"
          @export="openExport"
          @roles="rolesOpen = true"
          @deck="deckOpen = true"
          @stories="storiesOpen = true"
          @summary="summaryOpen = true"
        />
        <LazySyncNudge v-if="ring" :room="ring.roomId" />
      </div>
      <ChatPanel />
      <ShortcutsDialog poker />
      <PresenterJoin v-if="ui.presenter" />
      <DestroyDialog :phrase="pt('poker.pageTitle')" />
      <ConfirmDialog
        v-model:open="takeoverOpen"
        confirm-icon="lucide:key-round"
        :title="t('roles.takeover.title')"
        :message="t('roles.takeover.msg', { name: leadName })"
        :confirm-label="t('roles.takeover.ok')"
        @confirm="takeOver"
      />
      <TalkBanner />
      <LiveRegions />
      <div class="region" :class="{ beside }" tabindex="0" data-testid="poker-region">
        <section class="table" :aria-label="pt('poker.table.title')">
          <p v-if="view.story" class="story" data-testid="poker-story-line">
            <a
              v-if="storyLink"
              class="key"
              :href="storyLink"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="pt('poker.stories.link', { key: view.story.key! })"
              data-testid="poker-story-line-link"
              >{{ view.story.key }}</a
            >
            <span v-if="storyHost" class="muted" data-testid="poker-story-line-host">({{ storyHost }})</span>
            <span v-else-if="view.story.key" class="key">{{ view.story.key }}</span> {{ view.story.title }}
          </p>
          <PokerTable :seats="view.seats" :revealed="!!round?.revealed" @invite="openInvite">
            <template v-if="oval" #center>
              <p class="round">{{ title }}</p>
              <p class="muted">{{ status }}</p>
              <Button
                variant="primary"
                v-if="action === 'reveal'"
                class="act"
                data-testid="poker-reveal"
                @click="client?.reveal()"
              >
                <Icon name="lucide:eye" /> {{ pt('poker.reveal') }}
              </Button>
              <Button
                variant="primary"
                v-else-if="action === 'invite'"
                class="act"
                data-testid="poker-invite-cta"
                @click="openInvite"
              >
                <Icon name="lucide:user-plus" /> {{ pt('poker.invite.cta') }}
              </Button>
            </template>
          </PokerTable>
          <p v-if="hint && dock !== 'revealed' && !beside" class="hint" data-testid="poker-hint">{{ hint }}</p>
          <PokerThrows v-if="oval && view.seats.length > 1" :flying="flying" @throw="client?.throwEmoji($event)" />
        </section>
        <PokerResults
          v-if="view.stats"
          :stats="view.stats"
          :verdict="view.verdict"
          :outliers="view.outliers"
          :special="view.special"
          :signals="view.signals"
          :unreadable="view.unreadable"
          :decided="round?.decided ?? null"
          :moderator="view.moderator"
          :history="view.history"
          :velocity="isNumericDeck(view.deck) ? view.velocity : undefined"
          @use="client?.decide($event)"
          @explain="client?.explain($event)"
        />
        <aside v-else-if="beside" class="card-panel" :aria-label="pt('poker.results.title')" data-testid="poker-panel">
          <p class="round">{{ title }}</p>
          <p class="muted">{{ status }}</p>
          <p v-if="hint" class="hint" data-testid="poker-hint">{{ hint }}</p>
        </aside>
      </div>
      <PokerDock v-if="dock !== 'none' && round">
        <template v-if="dock === 'hand'">
          <template v-if="!oval">
            <Button
              variant="primary"
              v-if="action === 'reveal'"
              class="act"
              data-testid="poker-reveal"
              @click="client?.reveal()"
            >
              <Icon name="lucide:eye" /> {{ pt('poker.reveal') }}
            </Button>
            <Button
              variant="primary"
              v-else-if="action === 'invite'"
              class="act"
              data-testid="poker-invite-cta"
              @click="openInvite"
            >
              <Icon name="lucide:user-plus" /> {{ pt('poker.invite.cta') }}
            </Button>
          </template>
          <PokerHand :deck="round.deck" :mine="view.mine" :rise="rise" @pick="client?.vote($event)" />
        </template>
        <div v-else-if="view.moderator" class="acts" data-testid="poker-acts">
          <Button
            class="act"
            :variant="primary === 'revote' ? 'primary' : 'secondary'"
            data-testid="poker-revote"
            @click="client?.nextRound(true)"
          >
            <Icon name="lucide:rotate-ccw" /> {{ pt('poker.revote') }}
          </Button>
          <Button
            class="act"
            :variant="primary === 'next' ? 'primary' : 'secondary'"
            data-testid="poker-next"
            @click="hasNextStory ? client?.nextStory() : client?.nextRound()"
          >
            <Icon name="lucide:skip-forward" /> {{ pt(hasNextStory ? 'poker.nextStory' : 'poker.next') }}
          </Button>
        </div>
        <p v-else-if="hint" class="hint" data-testid="poker-hint">{{ hint }}</p>
      </PokerDock>
      <ShareDialog
        kind="poker"
        :words="{ title: pt('poker.invite'), intro: pt('poker.invite.hint'), app: pt('poker.pageTitle') }"
        :open="inviteOpen"
        :link="shareUrl"
        :hash="roomHash"
        :passcode="view.steerer ? passcode : null"
        @update:open="inviteOpen = $event"
      />
      <LazyExportDialog v-if="exportMounted" :poker="exportSource" />
      <PokerSummary
        v-model:open="summaryOpen"
        :summary="view.summary"
        :stories="view.stories"
        @export="((summaryOpen = false), openExport())"
      />
      <PokerStories
        v-model:open="storiesOpen"
        :stories="view.stories"
        :moderator="view.steerer"
        :site="view.jiraSite"
        :field="view.estimateField"
        @import-jira="((storiesOpen = false), (importOpen = true))"
        @from-retro="((storiesOpen = false), (retroOpen = true))"
        @to-retro="((storiesOpen = false), (backOpen = true))"
        @add="client?.addStory($event)"
        @paste="client?.importStories($event)"
        @select="(client?.selectStory($event), (storiesOpen = false))"
        @edit="(id, t, k) => client?.editStory(id, t, k)"
        @remove="client?.removeStory($event)"
        @move="(id, to) => client?.moveStory(id, to)"
      />
      <PokerToRetro v-model:open="backOpen" :estimates="estimatesBack" />
      <PokerFromRetro
        v-model:open="retroOpen"
        @add="(titles) => (client?.importStories(titles.join('\n')), (storiesOpen = true))"
      />
      <PokerImport
        v-model:open="importOpen"
        :stories="view.stories"
        :deck="view.deck"
        :jira-site="view.jiraSite"
        :estimate-field="view.estimateField"
        :fresh="fresh"
        @import="importJira"
      />
      <PokerDeckSwitch
        v-model:open="deckOpen"
        :view="view"
        @use="
          (c, startNew) => client?.setDeck(c.cards, { look: c.look, ...(c.team ? { name: c.name } : {}) }, startNew)
        "
      />
      <PokerRoles
        v-model:open="rolesOpen"
        :seats="view.seats.filter((x) => !x.me && x.voter)"
        :theme-id="view.themeId ?? theme.themeId"
        :everyone="view.everyone"
        :auto-reveal="view.autoReveal"
        :countdown="view.countdown"
        :quick="view.quick"
        :velocity="view.velocity"
        :numeric="isNumericDeck(view.deck)"
        @velocity="setVelocity"
        @deck="((rolesOpen = false), (deckOpen = true))"
        @transfer="client?.transfer($event)"
        @rename="(k, n) => client?.rename(k, n)"
        @everyone="client?.setEveryone($event)"
        @theme="client?.setTheme($event)"
        @rhythm="client?.setRhythm($event)"
        @close="((rolesOpen = false), ui.open('destroy'))"
      />
    </template>

    <PasscodeDialog v-else-if="needsCode" :open="true" :wrong="wrongCode" @submit="unlock" />

    <template v-else>
      <PokerBar :title="pt('poker.pageTitle')" />
      <p v-if="view?.closed || view?.removed" class="callout" role="alert" data-testid="poker-closed">
        {{ pt(view.removed ? 'poker.removed' : 'poker.closed') }}
        <NuxtLink to="/" class="btn btn-sm"><Icon name="lucide:arrow-left" /> {{ pt('poker.back') }}</NuxtLink>
      </p>
      <p v-else-if="badLink" class="callout" role="alert" data-testid="poker-bad-link">
        {{ pt('poker.error.link') }}
        <NuxtLink to="/poker" class="btn btn-sm"><Icon name="lucide:arrow-left" /> {{ pt('poker.back') }}</NuxtLink>
      </p>
      <p v-else-if="view" class="callout" role="alert" data-testid="poker-board-hint">
        {{ pt('poker.board.hint') }}
        <a :href="boardHref" class="btn btn-sm"><Icon name="lucide:layout-dashboard" /> {{ pt('poker.board.open') }}</a>
      </p>
    </template>
  </main>
</template>

<style scoped>
/* Not yet in the room (the name step, a bad link, a board's link): the look of the start page, a bar over one column. */
.room {
  display: grid;
  align-content: start;
}
/* A hint takes two lines at most (K12): the names of the people waited for are the one part that can be long, and the status line of the bar has the count. */
.hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
  text-align: center;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
}
.line {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
h1 {
  margin: 0;
  font-size: var(--fs-3xl);
  line-height: 1.1;
}
/* In the room: the bar, the middle region and the dock over the dynamic viewport. The middle region is the only thing that scrolls. */
.room.live {
  height: 100dvh;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  align-content: stretch;
}
.region {
  min-height: 0;
  overflow-y: auto;
  padding: calc(var(--sp-1) / 2) max(var(--sp-3), calc((100% - 44rem) / 2)) var(--sp-2);
  display: grid;
  gap: var(--sp-2);
  align-content: start;
}
.table {
  display: grid;
  gap: var(--sp-2);
}
/* The middle region scrolls when a crowd needs more room than there is: it takes the focus so that the keyboard can scroll it. */
.region:focus-visible {
  outline-offset: -2px;
}
.story {
  margin: 0;
  text-align: center;
  font-weight: var(--fw-semi);
  overflow-wrap: anywhere;
}
.story .key {
  font-size: var(--fs-sm);
  color: var(--muted);
}
.acts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}
/* The primary action of a phone is 48 px high; the buttons of the dock are never smaller than a thumb. The filled one has the quiet shadow of a card, no glow. */
.act {
  min-block-size: 48px;
}
.act.btn-primary {
  box-shadow: var(--shadow-1);
}
.round {
  margin: 0;
  font-family: var(--f-display);
  font-size: calc(var(--fs-xl) * var(--type-scale, 1));
  font-weight: var(--fw-bold);
  line-height: 1.1;
}
.muted {
  margin: 0;
  font-size: calc(var(--fs-sm) * var(--type-scale, 1));
  color: var(--muted);
}
@media (min-width: 600px) {
  .act {
    min-block-size: var(--tap);
    justify-self: center;
    min-inline-size: 12rem;
  }
  .acts {
    grid-template-columns: repeat(2, minmax(10rem, 14rem));
    justify-content: center;
  }
  /* A tablet: the table takes what the results leave, the results come under it (a flex column: WebKit keeps a stale track when a grid row takes the rest of a
     region by min-content). The region scrolls only when the count of seats needs more room than there is. */
  .region {
    display: flex;
    flex-direction: column;
    padding-inline: var(--sp-3);
    align-content: normal;
  }
  .table {
    flex: 1 1 0;
    min-block-size: min-content;
    display: flex;
    flex-direction: column;
  }
  .table > :deep(.stage) {
    flex: 1 0 auto;
  }
  .region > :not(.table) {
    flex: none;
  }
}
/* A laptop and wider: the table at the left, the results (or the quiet round panel before the reveal) at the right. */
@media (min-width: 1024px) {
  .region.beside {
    flex-direction: row;
    column-gap: var(--sp-4);
  }
  .region.beside > .table {
    min-inline-size: 0;
  }
  .region.beside > :not(.table) {
    flex: 0 0 calc(340px * var(--type-scale, 1));
    align-self: flex-start;
  }
}
</style>
