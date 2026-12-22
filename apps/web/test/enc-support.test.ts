import { describe, expect, it } from 'vitest'
import { buildWs2Url, toError } from '../app/transport/encrypted-support'

describe('encrypted transport support helpers', () => {
  it('maps every ignore reason to an error code', () => {
    expect(toError('rate-limited')).toBe('limit-reached')
    for (const r of ['hidden', 'closed', 'not-facilitator', 'no-genesis', 'bad-genesis', 'duplicate-genesis'] as const)
      expect(toError(r)).toBe('forbidden')
    for (const r of ['agent-revoked', 'agent-expired', 'agent-scope', 'agent-quota'] as const)
      expect(toError(r)).toBe('forbidden')
    expect(toError('invalid')).toBe('invalid')
  })

  it('builds the socket url from the base or from the page location', () => {
    expect(buildWs2Url('wss://relay.example/', 'r1', { protocol: 'https:', host: 'h' })).toBe(
      'wss://relay.example/ws2?room=r1',
    )
    expect(buildWs2Url('', 'a b', { protocol: 'https:', host: 'site.test' }, 5)).toBe(
      'wss://site.test/ws2?room=a%20b&cap=5',
    )
    expect(buildWs2Url('', 'r', { protocol: 'http:', host: 'localhost:8787' }, 0)).toBe(
      'ws://localhost:8787/ws2?room=r&cap=0',
    )
  })
})
