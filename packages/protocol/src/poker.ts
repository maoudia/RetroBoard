/**
 * The command of a poker room inside a signed event (change scrum-poker, ADR-0042). The wire only checks the shape: the fold is the judge of
 * every value (round id, key, sealed card, deck, name), identically on every replica, so the schema does not repeat those rules.
 */
import type { DeckLook } from '@retroboard/domain'
import * as v from 'valibot'

const Text = v.string()

export const PokerCommandSchema = v.variant('t', [
  v.strictObject({ t: v.literal('seat.join'), name: Text }),
  v.strictObject({
    t: v.literal('story.add'),
    id: Text,
    title: Text,
    key: v.optional(Text),
    type: v.optional(Text),
    prior: v.optional(Text),
  }),
  v.strictObject({
    t: v.literal('story.import'),
    stories: v.array(
      v.strictObject({ id: Text, title: Text, key: v.optional(Text), type: v.optional(Text), prior: v.optional(Text) }),
    ),
  }),
  v.strictObject({ t: v.literal('story.select'), id: Text }),
  v.strictObject({ t: v.literal('story.edit'), id: Text, title: Text, key: v.optional(Text) }),
  v.strictObject({ t: v.literal('story.remove'), id: Text }),
  v.strictObject({ t: v.literal('story.move'), id: Text, to: v.number() }),
  v.strictObject({
    t: v.literal('settings.update'),
    deck: v.optional(v.array(Text)),
    autoReveal: v.optional(v.boolean()),
    everyone: v.optional(v.boolean()),
    countdown: v.optional(v.number()),
    quick: v.optional(v.boolean()),
    hue: v.optional(v.number()) /* ignored: sent by the first version of the card colours */,
    jiraSite: v.optional(v.nullable(Text)),
    estimateField: v.optional(v.nullable(Text)),
  }),
  // The fold judges the look and the name; a client that does not know the tag keeps and forwards it and shows plain cards.
  v.strictObject({
    t: v.literal('deck.style'),
    look: v.custom<DeckLook>((x) => typeof x === 'string'),
    name: v.optional(Text),
  }),
  // The room's theme: an older client keeps and forwards the tag and shows its device theme.
  v.strictObject({ t: v.literal('room.theme'), themeId: Text }),
  // The fold judges the number; an older client keeps and forwards the tag and shows no workdays.
  v.strictObject({ t: v.literal('room.velocity.set'), pointsPerDay: v.number(), enabled: v.boolean() }),
  v.strictObject({ t: v.literal('round.start'), round: Text, pub: Text, revote: v.optional(v.boolean()) }),
  v.strictObject({ t: v.literal('vote.seal'), round: Text, sealed: Text }),
  v.strictObject({ t: v.literal('round.reveal'), round: Text, key: Text }),
  v.strictObject({ t: v.literal('estimate.decide'), round: Text, card: Text }),
])

/** The tags of the poker commands this version reads: a poker command with another tag was written by a newer version (kept, not folded). */
export const POKER_COMMAND_TAGS: ReadonlySet<string> = new Set(
  PokerCommandSchema.options.map((o) => o.entries.t.literal),
)
