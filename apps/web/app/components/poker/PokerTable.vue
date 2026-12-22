<script setup lang="ts">
// The table of a poker room (changes scrum-poker, poker-design-v2 K3 and poker-rectangle-table): one seat per person around a rounded rectangle, on
// every screen. The stage is a CSS grid; `seatLayout` gives each seat its cell (the person at the bottom centre, the others clockwise in join order),
// and the DOM stays a list in join order, so the reading order and the tab order do not depend on the picture. A phone has a portrait table with the
// seats on its long sides. Alone, a ghost seat invites the team: it opens the same sheet as the Invite button of the bar. The middle of the table
// (a slot) holds the round and its primary action.
import type { SeatView } from '~/poker/client'
import { pt } from '~/poker/strings'
import { seatLayout } from '~/poker/table'

const props = defineProps<{ seats: readonly SeatView[]; revealed: boolean }>()
const emit = defineEmits<{ invite: [event: Event] }>()

const alone = computed(() => props.seats.length <= 1)
/** Places around the table, the ghost seat included. */
const places = computed(() => (alone.value ? 2 : props.seats.length))
/** The place of a seat counted from the person's own, clockwise: the person is at the bottom (0), the next to join follows. A person with no seat watches from outside the count. */
const mine = computed(() =>
  Math.max(
    0,
    props.seats.findIndex((s) => s.me),
  ),
)
const offset = (i: number) => (i - mine.value + places.value) % places.value
/** The seat size by count (K3): 96 px up to 8 places, 80 up to 14, 64 beyond. */
const size = computed(() => (places.value <= 8 ? 'l' : places.value <= 14 ? 'm' : 's'))
const layoutStore = useLayoutStore()
const phone = computed(() => layoutStore.cls === 'phone')
const layout = computed(() => seatLayout(places.value, phone.value))
const cell = (i: number) => {
  const c = layout.value.cells[i]!
  return { gridColumn: c.span > 1 ? `${c.col} / span ${c.span}` : `${c.col}`, gridRow: `${c.row}` }
}
const span = (i: number) => layout.value.cells[i]!.span
</script>

<template>
  <div class="stage" :data-size="size" :data-phone="phone" data-testid="poker-stage">
    <ul
      class="seats"
      :class="{ many: seats.length >= 9 }"
      :style="{ '--cols': layout.cols, '--rows': layout.rows }"
      data-testid="poker-seats"
    >
      <PokerSeat
        v-for="(seat, i) in seats"
        :key="seat.key"
        :seat="seat"
        :revealed="revealed"
        :index="i"
        :style="cell(offset(i))"
        :data-span="span(offset(i))"
      />
      <li v-if="alone" class="ghost-item" :style="cell(1)" :data-span="span(1)">
        <button type="button" class="ghost" data-testid="poker-ghost" @click="emit('invite', $event)">
          <Icon name="lucide:plus" class="plus" />
          <span>{{ pt('poker.invite') }}</span>
        </button>
      </li>
      <li class="felt" :style="{ gridColumn: layout.felt.col, gridRow: layout.felt.row }" data-testid="poker-felt">
        <slot name="center" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* The stage is a grid of seat cells around the table (see seatLayout); a seat is as wide as its size says, the table takes the middle cells.
   Phone: four columns, a seat is about 80 px wide; from 600 px the seats and the type scale grow with the density and the zoom of the person (6.4). */
.stage {
  --scale: calc(var(--type-scale, 1) * var(--dens-w, 1) * var(--zoom, 1));
  --seat-w: calc(80px * var(--scale));
  --seat-card: calc(var(--seat-w) / 2);
  inline-size: 100%;
}
.stage[data-size='s'] {
  --seat-w: calc(64px * var(--scale));
}
.stage[data-phone='false'] {
  --seat-w: calc(96px * var(--scale));
}
.stage[data-phone='false'][data-size='m'] {
  --seat-w: calc(80px * var(--scale));
}
.stage[data-phone='false'][data-size='s'] {
  --seat-w: calc(64px * var(--scale));
}
.seats {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  grid-auto-rows: minmax(0, auto);
  gap: var(--sp-1);
  justify-items: center;
  align-items: start;
}
.stage[data-phone='true'] {
  --seat-card: calc(var(--seat-w) * 0.34);
}
.stage[data-phone='true'] :deep(.seat) {
  --av: 16px;
  gap: 0;
  padding-block: 1px;
}
/* On a phone every seat is as wide as a column, a seat on two columns included. */
.stage[data-phone='true'] .seats > :deep(li) {
  inline-size: 100%;
}
.stage[data-phone='true'] .seats > :deep(li[data-span='2']) {
  inline-size: calc(50% - var(--sp-1) / 2);
}
.seats > :deep(li.seat),
.ghost-item {
  inline-size: min(100%, var(--seat-w));
}
.stage[data-phone='false'] .seats {
  grid-template-columns: repeat(var(--cols), minmax(var(--seat-w), 1fr));
  min-block-size: calc(var(--rows) * var(--seat-w) * 1.3);
}
.stage[data-phone='true'] .seats.many :deep(.name),
.stage[data-size='s'] :deep(.name) {
  font-size: var(--fs-xs);
}
/* The table itself: a rounded rectangle of the surface, holding the round and the primary action. */
.felt {
  justify-self: stretch;
  align-self: stretch;
  min-block-size: 64px;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--sp-2);
  padding: var(--sp-2);
  text-align: center;
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface2);
  box-shadow: inset 0 0 0 4px var(--surface);
}
.ghost-item {
  display: grid;
}
.ghost {
  display: grid;
  place-items: center;
  align-content: center;
  gap: var(--sp-1);
  min-block-size: 44px;
  padding: var(--sp-1);
  border: 2px dashed var(--muted);
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--muted);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.ghost:hover {
  border-color: var(--accent);
  color: var(--text);
}
.plus {
  font-size: var(--fs-2xl);
}
@media (forced-colors: active) {
  .ghost {
    border-color: CanvasText;
    color: CanvasText;
  }
  .felt {
    border-color: CanvasText;
  }
}
</style>
