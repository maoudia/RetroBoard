import { afterEach, describe, expect, it, vi } from 'vitest'
import { showAttentionNotice } from '../app/utils/system-notify'

class FakeNotification {
  static permission = 'granted'
  static made: FakeNotification[] = []
  onclick: (() => void) | null = null
  closed = false
  constructor(
    public title: string,
    public opts: NotificationOptions,
  ) {
    FakeNotification.made.push(this)
  }
  close() {
    this.closed = true
  }
}
const notice = (over = {}) => ({
  tag: 'retroboard-voting',
  title: 'Voting is open',
  body: '',
  sound: false,
  onClick: vi.fn(),
  ...over,
})

afterEach(() => {
  vi.unstubAllGlobals()
  FakeNotification.made = []
  FakeNotification.permission = 'granted'
})

describe('showAttentionNotice', () => {
  it('uses one tag per category and is silent unless the sound is on', () => {
    vi.stubGlobal('Notification', FakeNotification)
    expect(showAttentionNotice(notice())).toBe(true)
    expect(showAttentionNotice(notice({ sound: true }))).toBe(true)
    expect(FakeNotification.made.map((n) => [n.opts.tag, n.opts.silent])).toEqual([
      ['retroboard-voting', true],
      ['retroboard-voting', false],
    ])
  })
  it('click runs the handler then closes the notification', () => {
    vi.stubGlobal('Notification', FakeNotification)
    const onClick = vi.fn()
    showAttentionNotice(notice({ onClick }))
    const n = FakeNotification.made[0]!
    n.onclick?.()
    expect(onClick).toHaveBeenCalledOnce()
    expect(n.closed).toBe(true)
  })
  it('shows nothing without the permission or without the API', () => {
    vi.stubGlobal('Notification', FakeNotification)
    FakeNotification.permission = 'denied'
    expect(showAttentionNotice(notice())).toBe(false)
    FakeNotification.permission = 'default'
    expect(showAttentionNotice(notice())).toBe(false)
    vi.stubGlobal('Notification', undefined)
    expect(showAttentionNotice(notice())).toBe(false)
    expect(FakeNotification.made).toHaveLength(0)
  })
  it('swallows a constructor that throws', () => {
    vi.stubGlobal(
      'Notification',
      Object.assign(
        function () {
          throw new Error('blocked')
        },
        { permission: 'granted' },
      ),
    )
    expect(showAttentionNotice(notice())).toBe(false)
  })
})
