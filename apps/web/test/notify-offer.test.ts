import { describe, expect, it } from 'vitest'
import { offerAnswer, shouldOfferNotify } from '../app/utils/notify-offer'

const base = { supported: true, permission: 'default', offer: 'new' as const, enabled: false }

describe('shouldOfferNotify', () => {
  it('offers once where a permission can still be asked', () => {
    expect(shouldOfferNotify(base)).toBe(true)
  })
  it.each([
    ['no Notification API', { supported: false }],
    ['already granted', { permission: 'granted' }],
    ['blocked by the browser', { permission: 'denied' }],
    ['offer already shown', { offer: 'shown' as const }],
    ['offer refused', { offer: 'refused' as const }],
    ['already turned on', { enabled: true }],
  ])('never offers with %s', (_n, over) => {
    expect(shouldOfferNotify({ ...base, ...over })).toBe(false)
  })
})

describe('offerAnswer', () => {
  it('turns system notifications on after a grant', () => {
    expect(offerAnswer(true)).toEqual({ systemNotify: true, notifyOffer: 'shown' })
  })
  it('remembers a refusal and keeps them off', () => {
    expect(offerAnswer(false)).toEqual({ systemNotify: false, notifyOffer: 'refused' })
  })
})
