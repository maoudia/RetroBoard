<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
const { t } = useT()
/**
 * The hero of the landing (change landing-redesign): the real board drawn from the product's own tokens (sticky notes,
 * surfaces, accent), and one control that shows the same board as the relay carries it, in ciphertext. The picture is
 * CSS only (the landing is prerendered under a strict CSP: no style attribute) and decorative: the control and its
 * caption carry the meaning. The motion is the explanation: notes land, cursors drift, text becomes ciphertext.
 */
const cols = [
  { title: 'Start', tone: 0, notes: ['landing.mock.n1', 'landing.mock.n2'] as const },
  { title: 'Stop', tone: 2, notes: ['landing.mock.n3', 'landing.mock.n4'] as const },
  { title: 'Continue', tone: 3, notes: ['landing.mock.n6'] as const },
]
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
/** Same length as the text, deterministic: the server render and the hydrated page agree. */
function cipher(text: string, seed: number): string {
  let s = seed * 9301 + text.length * 49297 + 1
  return Array.from(text, (c) => {
    s = (s * 9301 + 49297) % 233280
    return c === ' ' ? ' ' : ALPHABET[s % ALPHABET.length]
  }).join('')
}
let n = 0
const rows = cols.map((c) => ({
  ...c,
  items: c.notes.map((key) => {
    const k = n++
    return { key, n: k, secret: (txt: string) => cipher(txt, k) }
  }),
}))

const peek = ref(false)
</script>

<template>
  <figure class="mock" :data-peek="peek" data-testid="hero-board">
    <div class="tile">
      <div class="win" aria-hidden="true">
        <div class="bar">
          <strong class="title">
            <span class="plain">{{ t('landing.mock.sprint') }}</span>
            <span class="secret mono">{{ cipher(t('landing.mock.sprint'), 7) }}</span>
          </strong>
          <span class="timer"><i class="ring" />04:12</span>
          <span class="who"><b>A</b><b>B</b><b>C</b></span>
        </div>
        <div class="board">
          <section v-for="c in rows" :key="c.title" class="col" :class="`t${c.tone}`">
            <span class="h">{{ c.title }}</span>
            <article v-for="(it, i) in c.items" :key="it.key" class="note" :data-n="it.n">
              <span class="txt">
                <span class="plain">{{ t(it.key) }}</span>
                <span class="secret mono">{{ it.secret(t(it.key)) }}</span>
              </span>
              <span v-if="i === 0" class="vote"><Icon name="lucide:thumbs-up" />1</span>
            </article>
          </section>
        </div>
        <template v-if="cursorsEnabled()">
          <span v-for="c in ['a', 'b']" :key="c" class="cursor" :class="c"
            ><svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 1l11 6-5 1.5L6 14z" /></svg
            ><em>{{ c === 'a' ? 'Alice' : 'Bob' }}</em></span
          >
        </template>
      </div>
    </div>
    <figcaption class="cap">
      <Segmented
        class="view"
        :label="t('landing.peek.label')"
        :model-value="peek ? 'server' : 'team'"
        :options="[
          { value: 'team', label: t('landing.peek.team'), testid: 'peek-team' },
          { value: 'server', label: t('landing.peek.server'), testid: 'peek-server' },
        ]"
        @update:model-value="peek = $event === 'server'"
      >
        <template #default="{ option }">
          <Icon :name="option.value === 'team' ? 'lucide:users' : 'lucide:server'" /> {{ option.label }}
        </template>
      </Segmented>
      <span class="hint">{{ t('landing.peek.hint') }}</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.mock {
  display: grid;
  gap: var(--sp-4);
  margin: 0;
  min-width: 0;
}
/* The tile of the brand: orange for the people, a blue plate for the board, and the board stands out of it. */
.tile {
  margin-top: var(--sp-5);
  padding: 0 clamp(0.75rem, 3vw, 2rem) clamp(0.75rem, 3vw, 2rem);
  border-radius: var(--r-pane, 1.5rem);
  background:
    linear-gradient(104deg, transparent 57%, oklch(0.66 0.17 256) 57.2%, oklch(0.5 0.21 263)),
    radial-gradient(70% 120% at 18% 90%, oklch(0.84 0.1 62), transparent 62%), oklch(0.74 0.17 50);
  box-shadow: 0 1.6rem 2.6rem -1.4rem color-mix(in oklab, var(--person) 60%, var(--shade));
}
.win {
  position: relative;
  top: calc(var(--sp-5) * -1);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: 0 1.4rem 2.4rem -0.9rem rgb(22 39 107 / 0.42);
  overflow: hidden;
  text-align: left;
  color: var(--text);
}
.bar {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--border);
}
.title {
  flex: 1;
  min-width: 0;
  font-size: var(--fs-sm);
  font-weight: 650;
}
.timer {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-1) var(--sp-3);
  border-radius: var(--r-pill);
  background: var(--surface2);
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-semi);
}
.ring {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: conic-gradient(var(--accent) 0 70%, var(--border) 70% 100%);
}
.who {
  display: flex;
}
.who b {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-left: -6px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: hsl(var(--h) 70% 76%);
  color: var(--note-ink);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semi);
}
.who b:nth-child(1) {
  --h: 210;
}
.who b:nth-child(2) {
  --h: 140;
}
.who b:nth-child(3) {
  --h: 330;
}
.board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-3);
  padding: var(--sp-4);
  background: var(--bg);
}
.col {
  display: grid;
  align-content: start;
  gap: var(--sp-2);
  min-width: 0;
}
.col .h {
  margin: 0 0 var(--sp-1);
  color: var(--muted);
  font-size: var(--fs-xs);
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.note {
  position: relative;
  padding: var(--sp-3);
  border-radius: var(--r-sm);
  background: var(--note-0);
  color: var(--note-ink);
  font-size: var(--fs-sm);
  line-height: 1.35;
  box-shadow: var(--shadow-1);
  transition:
    background-color var(--dur-base),
    color var(--dur-base);
}
.t2 .note {
  background: var(--note-2);
}
.t3 .note {
  background: var(--note-3);
}
.txt {
  display: grid;
}
/* Both texts share one cell: the note keeps the height of the longer, and the swap never moves the board. */
.txt > *,
.title > * {
  grid-area: 1 / 1;
}
.title {
  display: grid;
}
.secret {
  opacity: 0;
  overflow-wrap: anywhere;
  font-size: var(--fs-xs);
  line-height: 1.5;
}
.mono {
  font-family: var(--f-mono);
}
.plain,
.secret {
  transition: opacity var(--dur-base);
}
[data-peek='true'] .plain {
  opacity: 0;
}
[data-peek='true'] .secret {
  opacity: 1;
}
[data-peek='true'] .note {
  background: var(--surface2);
  color: var(--muted);
}
.vote {
  position: absolute;
  inset: auto var(--sp-2) calc(var(--sp-2) * -1) auto;
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  padding: 2px var(--sp-2);
  border-radius: var(--r-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: var(--fs-xs);
  font-weight: 650;
}
.cursor {
  position: absolute;
  display: flex;
  align-items: flex-start;
  pointer-events: none;
}
.cursor svg {
  fill: var(--accent);
  stroke: var(--surface);
  stroke-width: 1;
}
.cursor.b svg {
  fill: var(--success);
}
.cursor em {
  margin: 14px 0 0 -2px;
  padding: 1px var(--sp-2);
  border-radius: var(--r-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: var(--fs-xs);
  font-style: normal;
}
.cursor.b em {
  background: var(--success);
  color: var(--surface);
}
.cursor.a {
  left: 24%;
  top: 56%;
}
.cursor.b {
  left: 62%;
  top: 34%;
}
.cap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-3) var(--sp-4);
}
.view :deep(button) {
  min-block-size: var(--tap, 44px);
}
.hint {
  flex: 1 1 16rem;
  color: var(--muted);
  font-size: var(--fs-sm);
  line-height: 1.45;
}

@media (max-width: 600px) {
  .col:nth-child(3) {
    display: none;
  }
  .board {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cursor.b {
    display: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .note {
    animation: land 0.5s var(--ease, ease-out) both;
    animation-delay: calc(0.25s + var(--i, 0) * 0.1s);
  }
  .note[data-n='1'] {
    --i: 1;
  }
  .note[data-n='2'] {
    --i: 2;
  }
  .note[data-n='3'] {
    --i: 3;
  }
  .note[data-n='4'] {
    --i: 4;
  }
  .cursor.a {
    animation: drift-a 9s ease-in-out infinite alternate;
  }
  .cursor.b {
    animation: drift-b 11s ease-in-out infinite alternate;
  }
  @keyframes land {
    from {
      opacity: 0;
      translate: 0 -14px;
      rotate: -2deg;
    }
  }
  @keyframes drift-a {
    to {
      translate: 18% -22%;
    }
  }
  @keyframes drift-b {
    to {
      translate: -26% 30%;
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .plain,
  .secret,
  .note {
    transition: none;
  }
}
</style>
