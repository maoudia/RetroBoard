import type { VerifiedEvent } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { EventLog } from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const FAC = 'f'.repeat(42) + 'A'
const ALICE = 'a'.repeat(42) + 'B'
const BOB = 'b'.repeat(42) + 'C'
const id = (n: number) => `01J${String(n).padStart(23, '0')}`
const genesis: VerifiedEvent = { id: id(1), at: 1, author: FAC, body: { t: 'genesis', roomId, facilitatorKey: FAC } }
const cmd = (
  n: number,
  at: number,
  author: string,
  c: Extract<VerifiedEvent['body'], { t: 'cmd' }>['cmd'],
): VerifiedEvent => ({ id: id(n), at, author, body: { t: 'cmd', cmd: c, name: null, showName: false } })

const post = cmd(2, 10, ALICE, { t: 'chat.post', text: 'minuts' })
const messageId = (() => {
  const l = new EventLog(roomId)
  l.insert(genesis)
  l.insert(post)
  return l.ledger.board!.chat![0]!.id
})()
const edit = cmd(3, 20, ALICE, { t: 'chat.edit', id: messageId, text: 'minutes' })
const other = cmd(4, 25, BOB, { t: 'chat.post', text: 'hi' })
const remove = cmd(5, 30, ALICE, { t: 'chat.delete', id: messageId })
const foldIn = (events: VerifiedEvent[]) => {
  const l = new EventLog(roomId)
  for (const e of events) l.insert(e)
  return l.ledger.board!.chat
}

describe('chat edits and deletes through the event log (change chat-message-controls)', () => {
  it('every arrival order of a post and its edit ends with the same chat', () => {
    const inOrder = foldIn([genesis, post, edit])
    expect(inOrder).toMatchObject([{ text: 'minutes', edited: true }])
    expect(foldIn([genesis, edit, post])).toEqual(inOrder)
    expect(foldIn([edit, post, genesis])).toEqual(inOrder)
  })

  it('a late joiner replaying the log sees the edited text and the tombstone, never the old text', () => {
    const chat = foldIn([remove, other, edit, post, genesis])
    expect(chat).toHaveLength(2)
    expect(chat![0]).toStrictEqual({ id: messageId, at: 10, removed: 'author' })
    expect(JSON.stringify(chat)).not.toContain('minut')
  })

  it('an edit that arrives after the delete leaves the message removed', () => {
    const lateEdit = cmd(6, 40, ALICE, { t: 'chat.edit', id: messageId, text: 'back' })
    expect(foldIn([genesis, post, remove, lateEdit])).toStrictEqual([{ id: messageId, at: 10, removed: 'author' }])
  })

  it('an edit or delete of an unknown message, or by someone else, changes nothing', () => {
    const base = foldIn([genesis, post])
    const stranger = cmd(7, 50, BOB, { t: 'chat.delete', id: messageId })
    const ghost = cmd(8, 51, ALICE, { t: 'chat.edit', id: 'nothing', text: 'x' })
    const meddler = cmd(9, 52, BOB, { t: 'chat.edit', id: messageId, text: 'x' })
    expect(foldIn([genesis, post, stranger, ghost, meddler])).toEqual(base)
  })

  it("a facilitator removes anyone's message and the chat clear removes the tombstones", () => {
    const mod = cmd(7, 50, FAC, { t: 'chat.delete', id: messageId })
    expect(foldIn([genesis, post, mod])).toStrictEqual([{ id: messageId, at: 10, removed: 'moderator' }])
    expect(foldIn([genesis, post, mod, cmd(8, 60, FAC, { t: 'chat.clear' })])).toEqual([])
  })
})
