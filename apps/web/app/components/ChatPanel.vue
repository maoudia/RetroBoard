<script setup lang="ts">
import { connectionState } from '@retroboard/application'
import { CHAT_TEXT_MAX } from '@retroboard/domain'
import type { Peer } from '@retroboard/domain'
import { hueBg, nameHue, peerHue } from '~/utils/avatar'
import { drawerSide, mirror } from '~/utils/chat-dock'
const { t, locale } = useT()

/**
 * Live chat (changes board-chat and toast-notifications-v2): a floating lateral drawer, never part of the board layout.
 * It slides in from the chosen side, can be minimised to a bubble that keeps the unread count, closed with X,
 * and shows who is online with their connection state and what they are doing.
 */
const chat = useChatStore()
const board = useBoardStore()
const live = useLiveStore()
const settings = useSettingsStore()
const text = ref('')
const input = ref<HTMLTextAreaElement | null>(null)
const log = ref<HTMLElement | null>(null)
const clearAsk = ref(false)
const layout = useLayoutStore()
/** The drawer opens on the side of the chat button when it rests on the left or right edge, else on the side chosen in the profile (change chat-floating-dock). */
const side = computed(() => drawerSide(settings.s.chatDock, settings.s.chatPlace, layout.chatSide ?? settings.s.chatSide))

const time = (at: number) => formatClock(at, locale.value)
const initial = (n: string | null) => (n?.trim()[0] ?? '?').toUpperCase()

/** People here now, with the dot of their connection (direct, relay, reconnecting) and what they do. */
const stateOf = (p: Peer) => connectionState({ me: p.me, conn: p.conn, direct: board.links?.direct ?? [], status: board.status, p2p: board.links?.p2p ?? false })
const people = computed(() => board.peers.filter((p) => !p.hidden))
const myState = computed(() => connectionState({ me: true, direct: board.links?.direct ?? [], status: board.status, p2p: board.links?.p2p ?? false }))
const typing = (p: Peer) => !p.me && live.status(p.conn).status === 'typing'
const showAll = ref(false)
/** More than four people: the chips would crowd the drawer, so they fold into a strip. */
const small = ref(false)
/** On a phone the people strip starts folded whatever the headcount: the messages need the room (change feedback-wave-7). */
const compact = computed(() => small.value || people.value.length > 4)
/** The sheet follows the visible part of the screen, so the keyboard never hides the messages or the field. */
const vv = ref({ h: 0, top: 0 })
function syncViewport() {
  small.value = window.matchMedia('(max-width: 600px)').matches
  const v = window.visualViewport
  vv.value = v && small.value ? { h: Math.round(v.height), top: Math.round(v.offsetTop) } : { h: 0, top: 0 }
}
onMounted(() => { syncViewport(); window.addEventListener('resize', syncViewport); window.visualViewport?.addEventListener('resize', syncViewport); window.visualViewport?.addEventListener('scroll', syncViewport) })
onBeforeUnmount(() => { window.removeEventListener('resize', syncViewport); window.visualViewport?.removeEventListener('resize', syncViewport); window.visualViewport?.removeEventListener('scroll', syncViewport) })
/** Typing first, then me, then the others; at most seven faces in the strip. */
const stripPeople = computed(() => [...people.value].sort((a, b) => Number(typing(b)) - Number(typing(a)) || Number(b.me) - Number(a.me)).slice(0, 7))
const someoneTyping = computed(() => people.value.filter(typing).map((p) => p.name ?? t('common.anonymous')))
const peerByName = (name: string | null) => (name ? people.value.find((p) => !p.me && p.name === name) : undefined)
/** Each author keeps the colour chosen in her profile: mine from settings, others from the presence broadcast. */
const avatar = (p: Peer) => hueBg(peerHue(p))
const avatarOf = (g: { name: string | null; mine: boolean }) => hueBg(g.mine ? settings.s.avatarHue : peerByName(g.name) ? peerHue(peerByName(g.name)!) : nameHue(g.name))
const hueOfGroup = (g: { name: string | null; mine: boolean }) => (g.mine ? settings.s.avatarHue : peerByName(g.name) ? peerHue(peerByName(g.name)!) : nameHue(g.name))

/** Consecutive lines of one author within four minutes read as one block. */
interface Line { id: string; text: string; at: number; edited?: true; removed?: 'author' | 'moderator' }
interface Group { key: string; name: string | null; mine: boolean; at: number; gone: boolean; items: Line[] }
const groups = computed<Group[]>(() => {
  const out: Group[] = []
  for (const m of chat.messages) {
    const line: Line = { id: m.id, text: m.text, at: m.at, ...(m.edited ? { edited: true as const } : {}), ...(m.removed ? { removed: m.removed } : {}) }
    const last = out.at(-1)
    // A tombstone names nobody: it never joins the block of an author and stands alone.
    if (!m.removed && last && !last.gone && last.mine === m.mine && last.name === m.name && m.at - last.items.at(-1)!.at < 240_000) last.items.push(line)
    else out.push({ key: m.id, name: m.name, mine: m.mine, at: m.at, gone: !!m.removed, items: [line] })
  }
  return out
})
/** Per-message controls (change chat-message-controls): one menu open at a time, one line edited at a time. */
const menuFor = ref<string | null>(null)
const editing = ref<string | null>(null)
const draft = ref('')
const canModerate = computed(() => board.access.canSteer)
const clearMsg = computed(() => t('chat.clear.msg', { n: chat.messages.length }))
const toggleMenu = (id: string) => { menuFor.value = menuFor.value === id ? null : id }
const focusRow = (id: string) => nextTick(() => (document.querySelector(`[data-testid="chat-msg-${id}"] .bub-text`) as HTMLElement | null)?.focus({ preventScroll: true }))
function startEdit(m: Line) {
  menuFor.value = null
  draft.value = m.text
  editing.value = m.id
  void nextTick(() => { const el = document.querySelector<HTMLTextAreaElement>('[data-testid="chat-edit-input"]'); el?.focus({ preventScroll: true }); el?.setSelectionRange(el.value.length, el.value.length) })
}
function cancelEdit() { const id = editing.value; editing.value = null; if (id) void focusRow(id) }
function saveEdit() {
  const id = editing.value
  if (!id) return
  const v = draft.value.trim()
  if (v && board.commands.editChatMessage(id, v).ok) { editing.value = null; void focusRow(id) } else if (!v) cancelEdit()
}
function onEditKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit() }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelEdit() }
}
/** Undo of my own delete (task 4.1): the line shows as removed to me for 5 s and the delete is only sent when the time is up or the page is left. */
const UNDO_MS = 5000
const pending = reactive(new Map<string, ReturnType<typeof setTimeout>>())
function commit(id: string) { const timer = pending.get(id); if (timer === undefined) return; clearTimeout(timer); pending.delete(id); board.commands.deleteChatMessage(id) }
function undo(id: string) { clearTimeout(pending.get(id)); pending.delete(id); void focusRow(id) }
const flush = () => { for (const id of [...pending.keys()]) commit(id) }
onMounted(() => window.addEventListener('pagehide', flush))
onBeforeUnmount(() => { window.removeEventListener('pagehide', flush); flush() })
function remove(id: string, mine: boolean) {
  menuFor.value = null
  if (mine) pending.set(id, setTimeout(() => commit(id), UNDO_MS))
  else board.commands.deleteChatMessage(id)
}
function onMenuKey(e: KeyboardEvent, id: string) {
  const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]')]
  const at = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(at + 1) % items.length]?.focus() }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(at - 1 + items.length) % items.length]?.focus() }
  else if (e.key === 'Tab') menuFor.value = null
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); menuFor.value = null; void nextTick(() => document.querySelector<HTMLElement>(`[data-testid="chat-more-${id}"]`)?.focus()) }
}
watch(menuFor, (id) => { if (id) void nextTick(() => document.querySelector<HTMLElement>(`[data-testid="chat-menu-${id}"] [role="menuitem"]`)?.focus()) })
/** A long press on a touch screen opens the menu (the button is for the pointer and the keyboard). */
let pressTimer: ReturnType<typeof setTimeout> | undefined
const LONG_PRESS_MS = 500
const pressStart = (e: PointerEvent, id: string) => { if (e.pointerType === 'touch') { clearTimeout(pressTimer); pressTimer = setTimeout(() => { menuFor.value = id }, LONG_PRESS_MS) } }
const pressEnd = () => clearTimeout(pressTimer)
onBeforeUnmount(() => clearTimeout(pressTimer))
const canAct = (g: Group) => g.mine || canModerate.value
const who = (g: Group) => (g.mine ? t('chat.me') : g.name ?? t('common.anonymous'))

function send() {
  const v = text.value.trim()
  if (!v) return
  if (board.commands.postChat(v).ok) { text.value = ''; void nextTick(() => grow()) }
}
function grow() { const el = input.value; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 112)}px` }
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
}
function scrollDown() { void nextTick(() => { if (log.value) log.value.scrollTop = log.value.scrollHeight }) }
watch(() => chat.messages.length, scrollDown)
watch(() => chat.open, (v) => { if (v) { scrollDown(); void nextTick(() => input.value?.focus({ preventScroll: true })) } })
function onEscape(e: KeyboardEvent) { if (e.key === 'Escape' && chat.open && !clearAsk.value && !editing.value && !menuFor.value) { e.stopPropagation(); chat.close() } }
onMounted(() => document.addEventListener('keydown', onEscape, true))
onBeforeUnmount(() => document.removeEventListener('keydown', onEscape, true))
const focused = ref(true)
const syncFocus = () => { focused.value = document.visibilityState === 'visible' && document.hasFocus() }
onMounted(() => { syncFocus(); window.addEventListener('focus', syncFocus); window.addEventListener('blur', syncFocus); document.addEventListener('visibilitychange', syncFocus) })
onBeforeUnmount(() => { window.removeEventListener('focus', syncFocus); window.removeEventListener('blur', syncFocus); document.removeEventListener('visibilitychange', syncFocus) })
const flip = () => {
  layout.setChatSide(side.value === 'right' ? 'left' : 'right')
  // The button follows the drawer: it rests on the edge the drawer opens on.
  if (settings.s.chatDock === 'snap' && settings.s.chatPlace.mode === 'snap' && (settings.s.chatPlace.edge === 'left' || settings.s.chatPlace.edge === 'right')) settings.patch({ chatPlace: mirror(settings.s.chatPlace) })
}
</script>

<template>
  <Transition name="chat">
    <aside v-if="chat.open" class="chat" :data-side="side" :style="vv.h ? { height: `${vv.h}px`, top: `${vv.top}px` } : undefined" :aria-label="t('chat.title')" data-testid="chat-panel">
      <header>
        <h2><Icon name="lucide:message-circle" /> {{ t('chat.title') }}</h2>
        <span class="online" :data-state="myState" :title="t(`presence.${myState}`)" data-testid="chat-online"><ConnDot :state="myState" /> {{ t('chat.online', { n: people.length }) }}</span>
        <span class="tools">
          <button v-if="board.access.canSteer && chat.messages.length" class="mini-btn" type="button" :aria-label="t('chat.clear')" :title="t('chat.clear')" data-testid="chat-clear" @click="clearAsk = true"><Icon name="lucide:trash" /></button>
          <button class="mini-btn" type="button" :aria-label="t('chat.flip')" :title="t('chat.flip')" data-testid="chat-flip" @click="flip"><Icon name="lucide:arrow-left-right" /></button>
          <button class="mini-btn" type="button" :aria-label="t('chat.minimize')" :title="t('chat.minimize')" data-testid="chat-minimize" @click="chat.minimize()"><Icon :name="side === 'right' ? 'lucide:chevrons-right' : 'lucide:chevrons-left'" /></button>
          <button class="mini-btn" type="button" :aria-label="t('chat.close')" :title="t('chat.close')" data-testid="chat-close" @click="chat.close()"><Icon name="lucide:x" /></button>
        </span>
      </header>

      <p v-if="settings.s.chatStatus" class="status muted" role="status" data-testid="chat-status"><ConnDot :state="myState" /> {{ t(`presence.${myState}`) }} - {{ focused ? t('chat.status.focused') : t('chat.status.away') }}</p>

      <div class="people" :class="{ compact }" :aria-label="t('participants.online')" data-testid="chat-people">
        <!-- Many people: an overlapping avatar strip (who is typing floats up), one tap opens the full roster. -->
        <button v-if="compact" class="strip" type="button" :aria-expanded="showAll" data-testid="chat-people-toggle" @click="showAll = !showAll">
          <span class="sr-only">{{ t('chat.people.toggle', { n: people.length }) }}</span>
          <span class="stack2" aria-hidden="true">
            <i v-for="(p, i) in stripPeople" :key="p.key ?? i" class="av" :class="{ typing: typing(p) }" :style="avatar(p)">{{ initial(p.name) }}<ConnDot class="cd" :state="stateOf(p)" /><span class="sr-only">{{ p.name ?? t('common.anonymous') }}</span></i>
          </span>
          <span v-if="people.length > stripPeople.length" class="more mono" aria-hidden="true">+{{ people.length - stripPeople.length }}</span>
          <Icon :name="showAll ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="chev" />
        </button>
        <ul v-if="!compact || showAll" class="roster" data-testid="chat-roster">
        <li v-for="(p, i) in people" :key="p.key ?? i" class="who" :class="{ typing: typing(p) }" :title="p.name ?? t('common.anonymous')">
          <span class="av" :style="avatar(p)">{{ initial(p.name) }}<ConnDot class="cd" :state="stateOf(p)" /></span>
          <span class="nm">{{ p.me ? t('chat.me') : p.name ?? t('common.anonymous') }}</span>
          <Icon v-if="p.role === 'facilitator' && !board.settings?.openFacilitation" name="lucide:crown" class="role" />
          <span v-if="typing(p)" class="dots" aria-hidden="true"><i /><i /><i /></span>
        </li>
        </ul>
      </div>

      <div ref="log" class="log" role="log" aria-live="polite" :aria-label="t('chat.log')" data-testid="chat-log">
        <ol class="items">
          <li v-if="!chat.messages.length" class="empty muted"><Icon name="lucide:messages-square" /><span>{{ t('chat.empty') }}</span></li>
          <TransitionGroup name="msg">
            <li v-for="g in groups" :key="g.key" class="grp" :class="{ mine: g.mine, gone: g.gone }">
              <span v-if="!g.mine && !g.gone" class="av sm" :style="avatarOf(g)" :data-hue="hueOfGroup(g)">{{ initial(g.name) }}<ConnDot v-if="peerByName(g.name)" class="cd" :state="stateOf(peerByName(g.name)!)" /></span>
              <div class="col">
                <span v-if="!g.gone" class="meta"><strong>{{ who(g) }}</strong> <time class="muted mono">{{ time(g.at) }}</time></span>
                <template v-for="m in g.items" :key="m.id">
                  <p v-if="m.removed" class="bub tomb muted" :data-testid="`chat-msg-${m.id}`" :data-removed="m.removed" :title="time(m.at)"><Icon name="lucide:ban" /> {{ t(m.removed === 'moderator' ? 'chat.removed.mod' : 'chat.removed') }}</p>
                  <p v-else-if="pending.has(m.id)" class="bub tomb muted" :data-testid="`chat-msg-${m.id}`" data-pending="true" role="status"><Icon name="lucide:ban" /> {{ t('chat.removed') }} <button class="undo" type="button" :data-testid="`chat-undo-${m.id}`" @click="undo(m.id)">{{ t('chat.undo') }}</button></p>
                  <div v-else class="line" :class="{ open: menuFor === m.id }" :data-testid="`chat-msg-${m.id}`" @pointerdown="pressStart($event, m.id)" @pointerup="pressEnd" @pointercancel="pressEnd" @pointermove="pressEnd">
                    <div v-if="editing === m.id" class="edit" :style="{ '--author': `hsl(${hueOfGroup(g)} 75% 78%)` }">
                      <label class="sr-only" :for="`chat-edit-${m.id}`">{{ t('chat.edit.field') }}</label>
                      <textarea :id="`chat-edit-${m.id}`" v-model="draft" rows="2" :maxlength="CHAT_TEXT_MAX" :aria-describedby="`chat-edit-hint-${m.id}`" data-testid="chat-edit-input" @keydown="onEditKey" />
                      <span :id="`chat-edit-hint-${m.id}`" class="hint muted">{{ t('chat.edit.hint') }}<template v-if="draft.length > CHAT_TEXT_MAX - 40"> - {{ draft.length }}/{{ CHAT_TEXT_MAX }}</template></span>
                    </div>
                    <p v-else class="bub" :style="{ '--author': `hsl(${hueOfGroup(g)} 75% 78%)` }" :title="time(m.at)"><span class="bub-text" tabindex="-1">{{ m.text }}</span><small v-if="m.edited" class="edited" data-testid="chat-edited"> ({{ t('chat.edited') }})</small></p>
                    <template v-if="canAct(g) && editing !== m.id">
                      <button class="mini-btn more" type="button" aria-haspopup="menu" :aria-expanded="menuFor === m.id" :aria-label="t('chat.more')" :title="t('chat.more')" :data-testid="`chat-more-${m.id}`" @click="toggleMenu(m.id)"><Icon name="lucide:ellipsis" /></button>
                      <ul v-if="menuFor === m.id" class="menu" role="menu" :aria-label="t('chat.more')" :data-testid="`chat-menu-${m.id}`" @keydown="onMenuKey($event, m.id)">
                        <li v-if="g.mine" role="none"><button class="item" type="button" role="menuitem" :data-testid="`chat-edit-${m.id}`" @click="startEdit(m)"><Icon name="lucide:pencil" /> {{ t('chat.edit') }}</button></li>
                        <li role="none"><button class="item" type="button" role="menuitem" :data-testid="`chat-delete-${m.id}`" @click="remove(m.id, g.mine)"><Icon name="lucide:trash" /> {{ t('chat.delete') }}</button></li>
                      </ul>
                    </template>
                  </div>
                </template>
              </div>
            </li>
          </TransitionGroup>
        </ol>
      </div>
      <p v-if="someoneTyping.length" class="typing-line muted" role="status" aria-live="polite">{{ t('chat.typing', { names: someoneTyping.join(', ') }) }}</p>

      <form class="compose" @submit.prevent="send">
        <label class="sr-only" for="chat-input">{{ t('chat.placeholder') }}</label>
        <textarea id="chat-input" ref="input" v-model="text" rows="1" :maxlength="CHAT_TEXT_MAX" :placeholder="t('chat.placeholder')" data-testid="chat-input" @keydown="onKey" @input="grow" />
        <button class="send" type="submit" :disabled="!text.trim()" :aria-label="t('chat.send')" :title="t('chat.send')" data-testid="chat-send"><Icon name="lucide:send" /><span class="sr-only">{{ t('chat.send') }}</span></button>
      </form>
      <ConfirmDialog v-model:open="clearAsk" danger :title="t('chat.clear.title')" :message="clearMsg" :confirm-label="t('chat.clear.ok')" @confirm="board.commands.clearChat()" />
    </aside>
  </Transition>

  <!-- Minimised: a button that snaps to the screen edges with the unread count; one tap brings the drawer back (ChatBubble). -->
  <ChatBubble />
</template>

<style scoped>
.chat {
  position: fixed; z-index: 45; top: calc(var(--toolbar-actual, 64px) + 2.6rem); /* clears the agenda strip under the toolbar */ bottom: 12px; width: min(380px, calc(100vw - 16px)); display: flex; flex-direction: column;
  border: 1px solid var(--border); border-radius: calc(var(--r-card) + 4px); box-shadow: var(--shadow-2); overflow: hidden;
  background: var(--surface); /* opaque: the board must not show through (feedback-wave-4) */
}
.chat[data-side="right"] { right: calc(8px + env(safe-area-inset-right, 0px)); }
.chat[data-side="left"] { left: calc(8px + env(safe-area-inset-left, 0px)); }
header { display: flex; align-items: center; gap: .5rem; padding: .65rem .75rem .5rem; }
h2 { display: flex; align-items: center; gap: .4rem; font-size: var(--fs-lg); margin: 0; }
.online { display: inline-flex; align-items: center; gap: .35rem; padding: .15rem .6rem; border-radius: 999px; background: var(--accent-soft); font-size: var(--fs-xs); font-weight: 700; }
.tools { margin-inline-start: auto; display: inline-flex; gap: 2px; }
.status { display: flex; align-items: center; gap: .4rem; margin: 0; padding: 0 .75rem .35rem; font-size: var(--fs-xs); }
.people { display: grid; gap: .4rem; margin: 0; padding: .15rem .75rem .6rem; border-bottom: 1px solid var(--border); }
.roster { display: flex; flex-wrap: wrap; gap: .35rem; margin: 0; padding: 0; list-style: none; max-height: 7.5rem; overflow-y: auto; }
.strip { display: inline-flex; align-items: center; gap: .5rem; width: fit-content; max-width: 100%; padding: .15rem .5rem .15rem .25rem; border: 1px solid var(--border); border-radius: 999px; background: var(--surface2); color: inherit; cursor: pointer; }
.stack2 { display: inline-flex; }
.stack2 .av { margin-inline-start: -8px; border: 2px solid var(--surface); transition: transform .2s ease; }
.stack2 .av:first-child { margin-inline-start: 0; }
.stack2 .av.typing { transform: translateY(-3px); box-shadow: 0 0 0 2px var(--accent); }
.more { font-size: var(--fs-sm); font-weight: 700; }
.chev { color: var(--muted); }
@media (prefers-reduced-motion: reduce) { .stack2 .av { transition: none; } }
.who { display: inline-flex; align-items: center; gap: .4rem; flex: none; padding: .2rem .6rem .2rem .25rem; border-radius: 999px; background: var(--surface2); border: 1px solid var(--border); font-size: var(--fs-sm); font-weight: 600; }
.who.typing { border-color: var(--accent); }
.nm { max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.role { color: var(--warn, var(--accent)); font-size: var(--fs-sm); }
.av { position: relative; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; font-weight: 800; font-size: var(--fs-xs); color: #1b1b1b; flex: none; }
.av.sm { width: 28px; height: 28px; align-self: flex-end; }
.cd { position: absolute; right: -3px; bottom: -3px; outline: 2px solid var(--surface); }
.dots { display: inline-flex; gap: 2px; }
.dots i { width: 4px; height: 4px; border-radius: 50%; background: var(--accent); animation: chat-dot 1s ease-in-out infinite; }
.dots i:nth-child(2) { animation-delay: .15s; } .dots i:nth-child(3) { animation-delay: .3s; }
@keyframes chat-dot { 50% { transform: translateY(-3px); opacity: .5; } }
.log { flex: 1; min-height: 0; padding: .75rem; overflow-y: auto; scrollbar-width: thin; }
.items { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: .8rem; min-height: 100%; }
.empty { margin: auto; display: grid; justify-items: center; gap: .5rem; text-align: center; font-size: var(--fs-sm); }
.empty :deep(svg) { font-size: var(--fs-3xl); opacity: .6; }
.grp { display: flex; gap: .5rem; align-items: flex-end; max-width: 92%; }
.grp.mine { align-self: flex-end; flex-direction: row-reverse; }
.col { display: grid; gap: 3px; min-width: 0; }
.grp.mine .col { justify-items: end; }
.meta { display: flex; gap: .5rem; align-items: baseline; font-size: var(--fs-xs); padding-inline: .35rem; }
.bub { border-inline-start: 4px solid var(--author, var(--border)); margin: 0; padding: .45rem .8rem; border-radius: var(--r-card) var(--r-card) var(--r-card) var(--r-xs); background: var(--surface2); border: 1px solid var(--border); font-size: var(--fs-md); line-height: 1.35; overflow-wrap: anywhere; white-space: pre-wrap; width: fit-content; max-width: 100%; }
.grp.mine .bub { border-radius: var(--r-card) var(--r-card) var(--r-xs) var(--r-card); background: var(--accent); border-color: var(--accent); border-inline-start-color: var(--author, var(--accent)); color: var(--accent-ink); }
.line { position: relative; display: flex; align-items: center; gap: 2px; max-width: 100%; }
.grp.mine .line { flex-direction: row-reverse; }
.bub-text { outline: none; }
.undo { min-height: 28px; padding: 0 .5rem; border: 0; border-radius: var(--r-sm); background: none; color: var(--accent); font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.undo:focus-visible { outline: 2px solid var(--accent); }
.edited { font-size: var(--fs-xs); opacity: .75; }
.tomb { display: inline-flex; align-items: center; gap: .35rem; background: transparent; border-style: dashed; font-size: var(--fs-sm); font-style: italic; }
.grp.mine.gone { align-self: flex-start; }
.more { opacity: 0; flex: none; min-width: 28px; min-height: 28px; transition: opacity .15s; }
.line:hover .more, .line:focus-within .more, .line.open .more { opacity: 1; }
.menu { position: absolute; z-index: 2; top: 100%; inset-inline-end: 0; margin: 2px 0 0; padding: .25rem; list-style: none; min-width: 9rem; border: 1px solid var(--border); border-radius: var(--r-card); background: var(--surface); box-shadow: var(--shadow-2); }
.grp.mine .menu { inset-inline-end: auto; inset-inline-start: 0; }
.item { display: flex; align-items: center; gap: .5rem; width: 100%; min-height: 32px; padding: 0 .65rem; border: 0; border-radius: var(--r-sm); background: none; color: var(--text); font: inherit; font-size: var(--fs-md); text-align: start; cursor: pointer; }
.item:hover, .item:focus-visible { background: var(--accent-soft); outline: none; }
.item:focus-visible { box-shadow: inset 0 0 0 2px var(--accent); }
.edit { display: grid; gap: 2px; min-width: min(16rem, 100%); }
.edit textarea { width: 100%; resize: none; padding: .45rem .8rem; border: 1px solid var(--accent); border-inline-start: 4px solid var(--author, var(--accent)); border-radius: var(--r-card); background: var(--surface); color: inherit; font: inherit; font-size: var(--fs-md); line-height: 1.35; }
.edit .hint { font-size: var(--fs-xs); padding-inline: .35rem; }
@media (hover: none) and (pointer: coarse) { .more { display: none; } .item { min-height: 44px; } }
.typing-line { margin: 0; padding: 0 1rem .25rem; font-size: var(--fs-xs); }
.compose { display: flex; gap: .35rem; align-items: flex-end; margin: .5rem .75rem .75rem; padding: .25rem .3rem .25rem .5rem; border: 1px solid var(--control, var(--border)); border-radius: var(--r-pill); background: var(--surface2); }
.compose:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.compose textarea { flex: 1; min-width: 0; min-height: 40px; max-height: 7rem; resize: none; padding: .55rem .4rem; border: 0; border-radius: 0; background: transparent; color: inherit; font: inherit; font-size: var(--fs-md); line-height: 1.3; outline: none; }
.send { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--accent); color: var(--accent-ink); font-size: var(--fs-lg); cursor: pointer; transition: transform .15s var(--ease), opacity .15s; }
.send:hover:not(:disabled) { transform: scale(1.08); }
.send:disabled { opacity: .4; cursor: default; }

/* Phones: a full-height sheet (the field stays above the keyboard through the visual viewport), compact header. */
@media (max-width: 600px) {
  .chat { inset: 0; top: 0; bottom: auto; width: 100%; height: 100dvh; border-radius: 0; border: 0; }
  .chat[data-side] { left: 0; right: 0; }
  header { padding-top: calc(.65rem + env(safe-area-inset-top, 0px)); }
  .online { display: none; }
  .compose { margin-bottom: calc(.75rem + env(safe-area-inset-bottom, 0px)); }
  .people { padding-bottom: .4rem; }
  .grp { max-width: 96%; }
}

/* Slide in from the chosen edge, bubbles pop, new lines rise; none of it under reduced motion. */
.chat-enter-active, .chat-leave-active { transition: transform .38s var(--spring, cubic-bezier(.22, 1, .36, 1)), opacity .25s; }
.chat[data-side="right"].chat-enter-from, .chat[data-side="right"].chat-leave-to { transform: translateX(110%); opacity: 0; }
.chat[data-side="left"].chat-enter-from, .chat[data-side="left"].chat-leave-to { transform: translateX(-110%); opacity: 0; }
.msg-enter-active { animation: msg-in .3s var(--spring, cubic-bezier(.22, 1, .36, 1)); }
@keyframes msg-in { from { opacity: 0; transform: translateY(10px) scale(.97); } }
@media (prefers-reduced-motion: reduce) { .chat-enter-active, .chat-leave-active { transition: none; } .msg-enter-active, .dots i { animation: none; } }
</style>
