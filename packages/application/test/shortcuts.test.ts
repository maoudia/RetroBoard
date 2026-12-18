import { describe, expect, it } from 'vitest'
import {
  POKER_BOARD_SHORTCUTS,
  POKER_SHORTCUTS,
  resolvePokerShortcut,
  resolveShortcut,
  SHORTCUTS,
  type KeyContext,
  type KeyInput,
} from '../src'

const ctx = (over: Partial<KeyContext> = {}): KeyContext => ({
  enabled: true,
  typing: false,
  onControl: false,
  dialogOpen: false,
  facilitator: false,
  ...over,
})
const key = (k: string, over: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...over,
})

describe('resolveShortcut', () => {
  it('maps keys to actions, digits to columns', () => {
    expect(resolveShortcut(key('n'), ctx())).toEqual({ id: 'note.new' })
    expect(resolveShortcut(key('2'), ctx())).toEqual({ id: 'column.focus', digit: 2 })
    expect(resolveShortcut(key('P'), ctx())).toEqual({ id: 'presenter.toggle' })
    expect(resolveShortcut(key('p'), ctx())).toEqual({ id: 'drafts.publish' })
    expect(resolveShortcut(key('V'), ctx())).toEqual({ id: 'vote.remove' })
    expect(resolveShortcut(key('?'), ctx())).toEqual({ id: 'help.open' })
  })

  it('z zooms the focused note, but never while typing or when shortcuts are off (change note-zoom-on-double-tap)', () => {
    expect(resolveShortcut(key('z'), ctx())).toEqual({ id: 'note.zoom' })
    expect(resolveShortcut(key('z'), ctx({ typing: true }))).toBeNull()
    expect(resolveShortcut(key('z'), ctx({ enabled: false }))).toBeNull()
    expect(resolveShortcut(key('Enter'), ctx())).toEqual({ id: 'note.edit' })
  })

  it('does nothing while typing, in a dialog, while composing text or when switched off', () => {
    expect(resolveShortcut(key('p'), ctx({ typing: true }))).toBeNull()
    expect(resolveShortcut(key('p'), ctx({ dialogOpen: true }))).toBeNull()
    expect(resolveShortcut(key('p', { isComposing: true }), ctx())).toBeNull()
    expect(resolveShortcut(key('n'), ctx({ enabled: false }))).toBeNull()
  })

  it('never overrides browser or screen-reader shortcuts', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'altKey'] as const)
      expect(resolveShortcut(key('p', { [mod]: true }), ctx())).toBeNull()
  })

  it('keeps facilitator keys for facilitators', () => {
    for (const k of [' ', ']', '[', 'r', 't']) {
      expect(resolveShortcut(key(k), ctx())).toBeNull()
      expect(resolveShortcut(key(k), ctx({ facilitator: true }))).not.toBeNull()
    }
  })

  it('leaves Space and Enter to a focused button or link', () => {
    expect(resolveShortcut(key(' '), ctx({ facilitator: true, onControl: true }))).toBeNull()
    expect(resolveShortcut(key('Enter'), ctx({ onControl: true }))).toBeNull()
    expect(resolveShortcut(key('Enter'), ctx())).toEqual({ id: 'note.edit' })
    expect(resolveShortcut(key('n'), ctx({ onControl: true }))).toEqual({ id: 'note.new' })
  })

  it('has one owner per key and a description for each shortcut', () => {
    const keys = SHORTCUTS.flatMap((s) => s.keys)
    expect(new Set(keys).size).toBe(keys.length)
    for (const s of SHORTCUTS) {
      expect(s.label).toMatch(/^kbd\./)
      expect(s.display).not.toBe('')
    }
  })
})

describe('keyboard layouts (change keyboard-shortcuts-v2, own handler kept: event.key for characters, event.code for digits)', () => {
  it('AZERTY: the unshifted top row focuses columns through the physical key', () => {
    expect(resolveShortcut(key('&', { code: 'Digit1' }), ctx())).toEqual({ id: 'column.focus', digit: 1 })
    expect(resolveShortcut(key('\u00e9', { code: 'Digit2' }), ctx())).toEqual({ id: 'column.focus', digit: 2 })
    expect(resolveShortcut(key('3', { code: 'Digit3', shiftKey: true }), ctx())).toEqual({
      id: 'column.focus',
      digit: 3,
    })
    expect(resolveShortcut(key('&', { code: 'Digit1', shiftKey: true }), ctx())).toBeNull()
  })

  it('AZERTY: AltGr types "[" and "]" (reported as Ctrl+Alt on Windows) and still triggers the phase keys', () => {
    expect(
      resolveShortcut(
        key(']', { code: 'Minus', ctrlKey: true, altKey: true, altGraph: true }),
        ctx({ facilitator: true }),
      ),
    ).toEqual({ id: 'phase.next' })
    expect(
      resolveShortcut(
        key('[', { code: 'Digit5', ctrlKey: true, altKey: true, altGraph: true }),
        ctx({ facilitator: true }),
      ),
    ).toEqual({ id: 'phase.prev' })
    expect(resolveShortcut(key('ArrowRight', { ctrlKey: true, altKey: true, altGraph: true }), ctx())).toBeNull()
  })

  it('QWERTY keeps working and Ctrl/Alt alone still belong to the browser', () => {
    expect(resolveShortcut(key('1', { code: 'Digit1' }), ctx())).toEqual({ id: 'column.focus', digit: 1 })
    expect(resolveShortcut(key(']', { code: 'BracketRight' }), ctx({ facilitator: true }))).toEqual({
      id: 'phase.next',
    })
    expect(resolveShortcut(key('1', { code: 'Digit1', ctrlKey: true }), ctx())).toBeNull()
    expect(
      resolveShortcut(key(']', { code: 'BracketRight', ctrlKey: true, altKey: true }), ctx({ facilitator: true })),
    ).toBeNull()
  })
})

describe('resolvePokerShortcut', () => {
  const FIB = ['0', '1', '2', '3', '5', '8', '13', '?', 'coffee']
  it.each([
    ['r', 'poker.reveal'],
    ['n', 'poker.next'],
    ['v', 'poker.revote'],
    ['R', 'poker.reveal'],
  ])('%s is %s', (k, id) => {
    expect(resolvePokerShortcut(key(k), ctx(), FIB)).toBe(id)
  })
  it('is silent while typing, in a dialog, on a control, with a modifier, composing or switched off', () => {
    for (const c of [{ typing: true }, { dialogOpen: true }, { onControl: true }, { enabled: false }])
      expect(resolvePokerShortcut(key('r'), ctx(c), FIB)).toBeNull()
    expect(resolvePokerShortcut(key('r', { ctrlKey: true }), ctx(), FIB)).toBeNull()
    expect(resolvePokerShortcut(key('r', { metaKey: true }), ctx(), FIB)).toBeNull()
    expect(resolvePokerShortcut(key('r', { altKey: true }), ctx(), FIB)).toBeNull()
    expect(resolvePokerShortcut(key('r', { isComposing: true }), ctx(), FIB)).toBeNull()
    expect(resolvePokerShortcut(key('x'), ctx(), FIB)).toBeNull()
  })
  it('leaves a key that starts a card of the deck to the hand (no clash with the typed names)', () => {
    expect(resolvePokerShortcut(key('n'), ctx(), ['S', 'M', 'N'])).toBeNull()
    expect(resolvePokerShortcut(key('v'), ctx(), ['VIP'])).toBeNull()
    expect(resolvePokerShortcut(key('r'), ctx(), ['XS', 'S'])).toBe('poker.reveal')
  })
  it('lists each step once with its own key', () => {
    expect(POKER_SHORTCUTS.map((d) => d.keys[0])).toEqual(['r', 'n', 'v'])
    expect(POKER_BOARD_SHORTCUTS).toEqual(['share.open', 'export.open', 'presenter.toggle', 'help.open'])
    for (const id of POKER_BOARD_SHORTCUTS) expect(SHORTCUTS.some((d) => d.id === id)).toBe(true)
    expect(POKER_SHORTCUTS.map((d) => [d.id, d.label, d.display])).toEqual([
      ['poker.reveal', 'kbd.poker.reveal', 'r'],
      ['poker.next', 'kbd.poker.next', 'n'],
      ['poker.revote', 'kbd.poker.revote', 'v'],
    ])
  })
})
