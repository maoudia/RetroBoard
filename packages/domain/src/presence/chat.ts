/**
 * Board chat (change board-chat): plain text lines between the participants, kept in the signed event ledger
 * like everything else (so end-to-end encrypted and never stored on the server). The fold keeps the last
 * CHAT_MAX_MESSAGES lines, older ones leave every replica alike. Pure.
 */
import { CHAT_MAX_MESSAGES, CHAT_TEXT_MAX } from '../shared/limits'
import { done, fail, type HandlerMap } from '../shared/outcome'

export const chatHandlers: HandlerMap<'chat.post' | 'chat.edit' | 'chat.delete' | 'chat.clear'> = {
  'chat.post': (s, c, a, ctx) => {
    const text = c.text.trim()
    if (!text || text.length > CHAT_TEXT_MAX) return fail('invalid')
    const message = { id: ctx.newId(), cid: a.cid, name: a.showName && a.name ? a.name : null, at: ctx.now, text }
    return done({ ...s, chat: [...(s.chat ?? []), message].slice(-CHAT_MAX_MESSAGES) }, { meta: true })
  },
  /** Only the author edits (nobody puts words in somebody else's mouth). Unknown or removed: nothing changes. */
  'chat.edit': (s, c, a) => {
    const text = c.text.trim()
    if (!text || text.length > CHAT_TEXT_MAX) return fail('invalid')
    const list = s.chat ?? []
    const at = list.findIndex((x) => x.id === c.id)
    const m = list[at]
    if (!m) return fail('not-found')
    if (m.removed) return done(s, {})
    if (m.cid !== a.cid) return fail('forbidden')
    if (m.text === text) return done(s, {})
    return done({ ...s, chat: list.with(at, { ...m, text, edited: true as const }) }, { meta: true })
  },
  /** The author or a facilitator; the tombstone keeps id, time and who removed it, never the text or the author. */
  'chat.delete': (s, c, a) => {
    const list = s.chat ?? []
    const at = list.findIndex((x) => x.id === c.id)
    const m = list[at]
    if (!m) return fail('not-found')
    if (m.removed) return done(s, {})
    const mine = m.cid === a.cid
    if (!mine && !a.moderator) return fail('forbidden')
    return done(
      { ...s, chat: list.with(at, { id: m.id, at: m.at, removed: mine ? 'author' : 'moderator' }) },
      { meta: true },
    )
  },
  /** Facilitators only (see PRIVILEGED_COMMANDS). */
  'chat.clear': (s) => ((s.chat ?? []).length ? done({ ...s, chat: [] }, { meta: true }) : done(s, {})),
}
