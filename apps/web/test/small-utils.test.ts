import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEMES } from '@retroboard/themes'
import { newTarget, LANDING_KIND_KEY } from '../app/utils/new-target'
import { raiseAttention, setAttentionSink } from '../app/utils/attention-bus'
import { applyTheme } from '../app/utils/theme'
import { chime } from '../app/utils/sound'
import { download, exportLabels } from '../app/utils/export'
import { randomId, safeStorage } from '../app/utils/storage'
import { clockLabel, lastOpenedLabel } from '../app/utils/relative-time'
import {
  boardHash,
  hashFromScan,
  inviteFromHash,
  inviteRoomId,
  isRetiredLink,
  newKeyRing,
  participantLink,
} from '../app/utils/invite'
import { dismissNudge, nudgeDismissed } from '../app/utils/sync-nudge'
import { goalHint, goalLabel, moodLabel, reasonLabel, themeReasonLabel, errorLabel } from '../app/utils/labels'
import { trendsFor } from '../app/utils/trends'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('new-target', () => {
  it('follows the landing choice and falls back to a retro', () => {
    const ls = memoryStorage()
    vi.stubGlobal('localStorage', ls)
    expect(newTarget()).toEqual({ path: '/new' })
    ls.setItem(LANDING_KIND_KEY, 'poker')
    expect(newTarget()).toEqual({ path: '/new', query: { kind: 'poker' } })
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('private mode')
      },
    })
    expect(newTarget()).toEqual({ path: '/new' })
  })
})

describe('attention bus', () => {
  it('reaches the sink once set and nobody once cleared', () => {
    const got: unknown[] = []
    raiseAttention([])
    setAttentionSink((e) => got.push(e))
    raiseAttention([])
    setAttentionSink(null)
    raiseAttention([])
    expect(got).toHaveLength(1)
  })
})

describe('applyTheme', () => {
  it('writes the tokens and data attributes, the variant defaulting to the scheme', () => {
    const theme = THEMES[0]!
    const props = new Map<string, string>()
    const root = {
      style: { setProperty: (k: string, v: string) => props.set(k, v), colorScheme: '' },
      dataset: {},
    } as never as HTMLElement
    applyTheme(theme, undefined, root)
    expect(props.get('--bg')).toBeTruthy()
    expect(props.get('--note-0')).toBeTruthy()
    expect(root.style.colorScheme).toBe(theme.scheme)
    expect(root.dataset.theme).toBe(theme.id)
    expect(root.dataset.texture).toBe(theme.texture ?? 'flat')
    applyTheme({ ...theme, texture: undefined }, 'dark', root)
    expect(root.dataset.variant).toBe('dark')
    expect(root.dataset.texture).toBe('flat')
  })
})

describe('chime', () => {
  it('plays two notes and closes the context, or stays silent without audio', () => {
    vi.useFakeTimers()
    const node = () => ({
      connect: (n: unknown) => n,
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      frequency: {},
      start: vi.fn(),
      stop: vi.fn(),
    })
    const close = vi.fn()
    class Ctx {
      currentTime = 0
      destination = {}
      createOscillator = node
      createGain = node
      close = close
    }
    vi.stubGlobal('window', { AudioContext: Ctx })
    chime()
    vi.advanceTimersByTime(1500)
    expect(close).toHaveBeenCalledOnce()
    vi.stubGlobal('window', { webkitAudioContext: Ctx })
    chime()
    vi.stubGlobal('window', {})
    expect(() => chime()).not.toThrow()
  })
})

describe('export helpers', () => {
  it('labels through the dictionary and downloads a text and a binary file', () => {
    vi.useFakeTimers()
    expect(typeof exportLabels('error.not-found' as never)).toBe('string')
    const a = { href: '', download: '', click: vi.fn() }
    const blobs: Blob[] = []
    const revoke = vi.fn()
    vi.stubGlobal('document', { createElement: () => a })
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => (blobs.push(b), 'blob:x'), revokeObjectURL: revoke })
    download('a.csv', 'x', 'text/csv')
    download('b.bin', new Uint8Array([1]), 'application/octet-stream')
    expect(blobs.map((b) => b.type)).toEqual(['text/csv;charset=utf-8', 'application/octet-stream'])
    expect(a.click).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(2000)
    expect(revoke).toHaveBeenCalledTimes(2)
  })
})

describe('safeStorage', () => {
  it('round-trips JSON and never throws', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    safeStorage.set('k', { a: 1 })
    expect(safeStorage.get('k', null)).toEqual({ a: 1 })
    safeStorage.remove('k')
    expect(safeStorage.get('k', 'fb')).toBe('fb')
    localStorage.setItem('bad', '{')
    expect(safeStorage.get('bad', 'fb')).toBe('fb')
    const broken = {
      getItem: () => {
        throw new Error('x')
      },
      setItem: () => {
        throw new Error('x')
      },
      removeItem: () => {
        throw new Error('x')
      },
    }
    vi.stubGlobal('localStorage', broken)
    expect(() => {
      safeStorage.set('k', 1)
      safeStorage.remove('k')
    }).not.toThrow()
  })

  it('makes url-safe random ids', () => {
    expect(randomId()).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(randomId(32)).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})

describe('relative time', () => {
  const now = Date.UTC(2026, 5, 15, 12, 0)
  it.each([
    [0, 'en', 'just now'],
    [0, 'fr', "à l'instant"],
    [5 * 60_000, 'en', '5 minutes ago'],
    [3 * 3_600_000, 'en', '3 hours ago'],
    [86_400_000, 'en', 'yesterday'],
  ] as const)('says %i ms ago in %s', (ago, locale, text) => {
    expect(lastOpenedLabel(now - ago, now, locale)).toBe(text)
  })
  it('falls back to a date after a week and formats the clock', () => {
    expect(lastOpenedLabel(now - 10 * 86_400_000, now, 'en')).toMatch(/\d/)
    expect(lastOpenedLabel(now - 10 * 86_400_000, now, 'fr')).toMatch(/\d/)
    expect(lastOpenedLabel(now + 1000, now, 'en')).toBe('just now')
    expect(clockLabel(now, 'fr')).toMatch(/\d\d:\d\d/)
    expect(clockLabel(now, 'en')).toMatch(/\d\d:\d\d/)
  })
})

describe('invites', () => {
  it('builds participant links without the facilitator secret and reads them back', () => {
    const ring = newKeyRing()
    const invite = inviteFromHash(boardHash({ kind: 'ring', ring } as never, 'facilitator'))
    expect(invite).not.toBeNull()
    expect(inviteRoomId(invite!)).toBe(ring.roomId)
    const link = participantLink(invite!, 'https://x.test')
    expect(link.startsWith('https://x.test/boards#')).toBe(true)
    expect(link).not.toContain(ring.facilitatorSecret)
    expect(boardHash(invite!)).toBe(`#${link.split('#')[1]}`)
    expect(hashFromScan(`see ${link}`)).toBe(`#${link.split('#')[1]}`)
    expect(hashFromScan('no hash')).toBeNull()
    expect(hashFromScan('x#nonsense')).toBeNull()
  })
  it('spots a retired bare id and reads a legacy invite', () => {
    expect(isRetiredLink('#' + 'a'.repeat(22))).toBe(true)
    expect(isRetiredLink('#short')).toBe(false)
    const legacy = { kind: 'legacy', roomId: 'r' } as never
    expect(boardHash(legacy)).toBe('#r')
    expect(inviteRoomId(legacy)).toBe('r')
  })
})

describe('sync nudge storage and labels', () => {
  it('remembers a dismissal', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    expect(nudgeDismissed()).toBe(false)
    dismissNudge()
    expect(nudgeDismissed()).toBe(true)
  })
  it('resolves every label through the dictionary', () => {
    for (const s of [
      errorLabel('x' as never),
      reasonLabel('x' as never),
      themeReasonLabel('x' as never),
      goalLabel('fix'),
      goalHint('fix'),
      moodLabel(3),
    ])
      expect(typeof s).toBe('string')
  })
})

describe('trendsFor', () => {
  it('is null without a team', () => {
    const ws = { boards: {}, teams: [], lastTeamId: undefined } as never
    expect(trendsFor(ws, 'b', { actions: [] } as never)).toBeNull()
  })
})
