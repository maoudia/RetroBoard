// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made model context double */
import { afterEach, describe, expect, it } from 'vitest'
import { formatInvite, movedRing, participantRing } from '@retroboard/domain'
import { createWebMcpAdapter } from '../app/adapters/webmcp'
import { ballotKeysFor, createSessionAgreement, createSessionSigner, ed25519Verifier } from '../app/adapters/signing'
import { openMoved, sealMoved } from '../app/transport/room-move'

afterEach(() => {
  delete (document as any).modelContext
})

describe('last adapter branches', () => {
  it('gives no ballot keys for a facilitator secret of the wrong length', async () => {
    expect(await ballotKeysFor('AAAA')).toBeNull()
  })

  it('asks through the client when it can host the confirmation', async () => {
    let exec: any
    ;(document as any).modelContext = { registerTool: (d: any) => void (exec = d.execute) }
    const tool: any = {
      name: 't',
      title: 'T',
      description: 'd',
      inputSchema: {},
      readOnly: false,
      confirm: () => ({ title: 'x' }),
      run: async () => ({ ok: true }),
    }
    createWebMcpAdapter(async () => false).register([tool])
    const hosted = await exec({}, { requestUserInteraction: (ask: () => Promise<boolean>) => ask().then(() => true) })
    expect(JSON.parse(hosted.content[0].text)).toEqual({ ok: true })
  })

  it('opens a hand-off that carries the proof of a hybrid signer', async () => {
    const OLD = 'OldRoomIdOldRoomIdOldR1'
    const ring = movedRing(
      { roomId: OLD, roomKey: 'a'.repeat(22), facilitatorSecret: 'b'.repeat(22) },
      { roomId: 'NewRoomIdNewRoomIdNewR1', roomKey: 'c'.repeat(22) },
    )
    const link = formatInvite(participantRing(ring))
    const signer = await createSessionSigner({ get: () => null, set: () => undefined }, true)
    const bob = await createSessionAgreement()
    const ct = await sealMoved(signer, OLD, ring, { conn: 'c', xkey: bob.publicKey }, link)
    const seen: unknown[] = []
    const verifier = {
      verify: async (...a: unknown[]) => (
        seen.push(a[3]),
        ed25519Verifier.verify(...(a as [string, string, Uint8Array]))
      ),
    }
    await openMoved(bob, verifier as any, OLD, OLD, () => true, ct!)
    expect(typeof seen[0]).toBe('string')
  })
})
