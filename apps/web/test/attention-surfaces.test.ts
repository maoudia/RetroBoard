import { describe, expect, it } from 'vitest'
import { attentionSurfaces } from '../app/utils/attention-surfaces'

describe('attentionSurfaces', () => {
  it('says what works, loudest first, and always keeps the title', () => {
    expect(attentionSurfaces({ notification: true, badge: true })).toEqual([
      'attention.surface.system.yes',
      'attention.surface.badge.yes',
      'attention.surface.favicon',
      'attention.surface.title',
    ])
    expect(attentionSurfaces({ notification: false, badge: false })).toEqual([
      'attention.surface.system.no',
      'attention.surface.badge.no',
      'attention.surface.favicon',
      'attention.surface.title',
    ])
  })
})
