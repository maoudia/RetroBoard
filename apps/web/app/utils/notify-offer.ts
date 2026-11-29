export interface OfferInput {
  /** The Notification API exists in this browser. */
  supported: boolean
  /** `Notification.permission`. */
  permission: string
  /** The remembered answer to the offer. */
  offer: 'new' | 'shown' | 'refused'
  /** System notifications are already on. */
  enabled: boolean
}

/** The in-page offer is made once, only where a permission can still be asked and nothing was decided (change attention-and-notifications). */
export const shouldOfferNotify = (i: OfferInput): boolean =>
  i.supported && i.permission === 'default' && i.offer === 'new' && !i.enabled

/** What to remember after the person answered the offer: a refusal by the browser is kept so the offer never returns. */
export const offerAnswer = (granted: boolean): { systemNotify: boolean; notifyOffer: 'shown' | 'refused' } =>
  granted ? { systemNotify: true, notifyOffer: 'shown' } : { systemNotify: false, notifyOffer: 'refused' }
