/**
 * The command of a board's estimation phase inside a signed event (change board-estimation-phase, ADR-0046). Like the poker wire, the schema only checks
 * the shape: the fold is the judge of every value, identically on every replica. The rounds are the poker commands; the queue ones are this change's.
 */
import type { DeckLook } from '@retroboard/domain'
import * as v from 'valibot'

const Text = v.string()
const Items = v.array(Text)

export const EstimationCommandSchema = v.variant('t', [
  v.strictObject({ t: v.literal('seat.join'), name: Text }),
  // A board takes the deck, the auto-reveal and the countdown; the fold refuses a switch of a room.
  v.strictObject({
    t: v.literal('settings.update'),
    deck: v.optional(Items),
    autoReveal: v.optional(v.boolean()),
    countdown: v.optional(v.number()),
    hue: v.optional(v.number()),
  }),
  v.strictObject({
    t: v.literal('deck.style'),
    look: v.custom<DeckLook>((x) => typeof x === 'string'),
    name: v.optional(Text),
  }),
  v.strictObject({
    t: v.literal('round.start'),
    round: Text,
    pub: Text,
    revote: v.optional(v.boolean()),
    item: Text,
  }),
  v.strictObject({ t: v.literal('vote.seal'), round: Text, sealed: Text }),
  v.strictObject({ t: v.literal('round.reveal'), round: Text, key: Text }),
  v.strictObject({ t: v.literal('estimate.decide'), round: Text, card: Text }),
  v.strictObject({ t: v.literal('queue.set'), items: Items, sources: Items, deck: v.optional(Items) }),
  v.strictObject({ t: v.literal('queue.add'), items: Items }),
  v.strictObject({ t: v.literal('queue.move'), item: Text, to: v.number() }),
  v.strictObject({ t: v.literal('queue.skip'), item: Text }),
  v.strictObject({ t: v.literal('queue.pick'), item: Text }),
  v.strictObject({ t: v.literal('item.flag'), item: Text, flag: v.nullable(v.picklist(['parked', 'split'])) }),
  v.strictObject({ t: v.literal('estimate.set'), item: Text, card: Text, source: v.literal('import') }),
  v.strictObject({ t: v.literal('estimate.clear'), item: Text }),
])

/** The tags of the estimation commands this version reads: another tag was written by a newer version (kept, not folded). */
export const ESTIMATION_COMMAND_TAGS: ReadonlySet<string> = new Set(
  EstimationCommandSchema.options.map((o) => o.entries.t.literal),
)
