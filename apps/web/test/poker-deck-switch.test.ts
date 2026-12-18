/** Switching the deck of a room (change poker-deck-studio, 5.3): the moderator only, once a round, cards and look together, from the next round. */
import { describe, expect, it } from 'vitest'
import { formatInvite, parseInvite, participantRing } from '@retroboard/domain'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { presetCards } from '@retroboard/application'
import { PokerClient, type PokerView } from '../app/poker/client'
import { chan, pubFrames, relay, until } from './poker-harness'

const b64 = (n: number) => toBase64Url(randomBytes(n))
const FIB = presetCards('fibonacci')
const TEE = presetCards('tshirt')

describe('the deck switch of a room', () => {
  it("is the moderator's, once a round, applies from the next round, and costs two envelopes", async () => {
    const ring = { roomId: b64(16), roomKey: b64(32), facilitatorSecret: b64(32), pq: true as const }
    const lead = formatInvite(ring, 'facilitator')
    const guest = formatInvite(
      participantRing((parseInvite(lead) as { ring: Parameters<typeof participantRing>[0] }).ring),
      'participant',
    )
    const { WS, frames } = relay()
    const views: Record<string, PokerView | null> = { ann: null, bob: null }
    const make = (who: 'ann' | 'bob', fragment: string) => {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      return new PokerClient({
        ring: invite.ring,
        name: who,
        deck: who === 'ann' ? FIB : undefined,
        channel: chan(invite.ring, WS),
        onChange: (v) => {
          views[who] = v
        },
      })
    }
    const ann = make('ann', lead)
    const bob = make('bob', guest)
    await ann.start()
    await bob.start()
    await until(() => expect(views.bob?.round?.n).toBe(1))

    expect(bob.setDeck(TEE, { look: 'tee' })).toBe(false)
    const before = pubFrames(frames).reduce((n, f) => n + f.envs.length, 0)
    expect(ann.setDeck(TEE, { look: 'tee', name: 'Sizes' })).toBe(true)
    // Once a round: a second change in the same round is refused on the moderator's own device.
    expect(ann.setDeck(FIB, { look: 'spiral' })).toBe(false)
    await until(() => {
      for (const v of Object.values(views)) expect(v).toMatchObject({ look: 'tee', deckName: 'Sizes', deck: TEE })
    })
    // The round nobody voted in follows the cards (the domain does), the look is frozen at the next round.
    // Two envelopes carry the change (settings.update, deck.style); a presence envelope of a seat may share the window, so a few more are tolerated and
    // the refused second change above is what proves "once a round".
    const sent = pubFrames(frames).reduce((n, f) => n + f.envs.length, 0) - before
    expect(sent).toBeGreaterThanOrEqual(2)
    expect(sent).toBeLessThanOrEqual(4)
    ann.nextRound()
    await until(() => expect(views.bob?.round).toMatchObject({ n: 2, look: 'tee', deck: TEE }))
    // A new round is a new chance to change the deck.
    expect(ann.setDeck(FIB, { look: 'spiral' })).toBe(true)
    ann.close()
    bob.close()
  })
})
