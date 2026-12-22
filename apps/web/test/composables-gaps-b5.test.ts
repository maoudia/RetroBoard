import { beforeAll, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

vi.mock('~/utils/invite', () => ({
  inviteFromHash: () => {
    throw new Error('parser blew up')
  },
  inviteRoomId: () => '',
}))

beforeAll(async () => {
  await nuxtEnv()
  vi.stubGlobal('useNuxtApp', () => ({ $ports: {} }))
})

it('answers null when reading the link throws', async () => {
  const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
  expect(await useLiveCarryOver().loadFromLiveBoard('https://x.test/boards#anything')).toBeNull()
})
