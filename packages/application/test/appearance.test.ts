import { describe, expect, it } from 'vitest'
import {
  APPEARANCES,
  appearanceAfterShowName,
  defaultAppearance,
  parseAppearance,
  presenceLook,
  seenAs,
  sharesIcon,
  sharesName,
} from '../src'

describe('how others see me (change profile-avatars-and-team-space, 3.3)', () => {
  it('knows the four modes and ignores anything else', () => {
    expect(APPEARANCES).toEqual(['icon-name', 'name', 'icon', 'anonymous'])
    for (const a of APPEARANCES) expect(parseAppearance(a)).toBe(a)
    for (const bad of ['', 'full', 'ICON', null, undefined, 3, {}]) expect(parseAppearance(bad)).toBeNull()
  })

  it('shares the name with "icon and name" and "name only", the icon with "icon and name" and "icon only"', () => {
    expect(APPEARANCES.map(sharesName)).toEqual([true, true, false, false])
    expect(APPEARANCES.map(sharesIcon)).toEqual([true, false, true, false])
  })

  it('falls back to the old "show my name" switch while no mode was chosen', () => {
    expect(defaultAppearance(true)).toBe('icon-name')
    expect(defaultAppearance(false)).toBe('anonymous')
  })

  it('moves the mode with the switch without contradicting it', () => {
    expect(appearanceAfterShowName('anonymous', true)).toBe('icon-name')
    expect(appearanceAfterShowName('icon', true)).toBe('icon-name')
    expect(appearanceAfterShowName('name', true)).toBe('name')
    expect(appearanceAfterShowName('icon-name', true)).toBe('icon-name')
    expect(appearanceAfterShowName('icon-name', false)).toBe('anonymous')
    expect(appearanceAfterShowName('name', false)).toBe('anonymous')
    expect(appearanceAfterShowName('icon', false)).toBe('icon')
    expect(appearanceAfterShowName('anonymous', false)).toBe('anonymous')
  })

  it('sends only what the mode allows in the presence', () => {
    expect(presenceLook('icon-name', ' Ana ', 175)).toStrictEqual({
      name: 'Ana',
      showName: true,
      hue: 175,
      look: 'icon-name',
    })
    expect(presenceLook('name', 'Ana', 175)).toStrictEqual({ name: 'Ana', showName: true, hue: 175, look: 'name' })
    expect(presenceLook('icon', 'Ana', 175)).toStrictEqual({ name: null, showName: false, hue: 175, look: 'icon' })
    expect(presenceLook('anonymous', 'Ana', 175)).toStrictEqual({ name: null, showName: false, look: 'anonymous' })
  })

  it('sends the persona only with the modes that show an icon', () => {
    expect(presenceLook('icon-name', 'Ana', 175, 'rocket').persona).toBe('rocket')
    expect(presenceLook('icon', 'Ana', 175, 'rocket').persona).toBe('rocket')
    expect(presenceLook('name', 'Ana', 175, 'rocket').persona).toBeUndefined()
    expect(presenceLook('anonymous', 'Ana', 175, 'rocket').persona).toBeUndefined()
    expect('persona' in presenceLook('icon-name', 'Ana', 175)).toBe(false)
  })
  it('shares no name when none was typed, and no hue when none exists', () => {
    expect(presenceLook('icon-name', '   ', undefined)).toStrictEqual({
      name: null,
      showName: false,
      look: 'icon-name',
    })
    expect(presenceLook('icon', 'Ana', undefined)).toStrictEqual({ name: null, showName: false, look: 'icon' })
  })

  it('draws what the others draw', () => {
    expect(seenAs('icon-name', ' Ana ')).toEqual({ icon: true, name: 'Ana', neutral: false })
    expect(seenAs('name', 'Ana')).toEqual({ icon: false, name: 'Ana', neutral: false })
    expect(seenAs('icon', 'Ana')).toEqual({ icon: true, name: null, neutral: false })
    expect(seenAs('anonymous', 'Ana')).toEqual({ icon: false, name: null, neutral: true })
    expect(seenAs('icon-name', null)).toEqual({ icon: true, name: null, neutral: false })
    expect(seenAs('name', '  ')).toEqual({ icon: false, name: null, neutral: false })
  })
})
