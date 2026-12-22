import { beforeAll, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

vi.mock('~/utils/invite', () => ({
  inviteFromHash: () => ({ kind: 'legacy', roomId: 'room' }),
  inviteRoomId: () => 'room',
}))

beforeAll(async () => {
  await nuxtEnv()
  vi.stubGlobal('useNuxtApp', () => ({ $ports: {} }))
})

it('does not read a board from a legacy invite: it has no keys', async () => {
  const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
  expect(await useLiveCarryOver().loadBoardSnapshot('https://x.test/boards#room', () => true)).toBeNull()
})
