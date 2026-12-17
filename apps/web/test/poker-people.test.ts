import { describe, expect, it } from 'vitest'
import { seatNames } from '../app/poker/people'

const seats = [
  { key: 'a', name: 'Ann' },
  { key: 'b', name: 'ann' },
  { key: 'c', name: 'Bob' },
  { key: 'd', name: 'Ann' },
]

describe('the names of the seats', () => {
  it('keep the name of the seat, and tell two of the same name apart by their rank in join order', () => {
    expect([...seatNames(seats, {}, {}).values()]).toEqual(['Ann', 'ann (2)', 'Bob', 'Ann (3)'])
  })
  it("read the name given on arrival, then the moderator's rename over both", () => {
    const names = seatNames(seats, { c: 'Robert' }, { c: 'Bobby', a: 'Anna' })
    expect(names.get('c')).toBe('Bobby')
    expect(names.get('a')).toBe('Anna')
    expect(seatNames(seats, { c: 'Robert' }, {}).get('c')).toBe('Robert')
  })
  it('fall back to the seat name when an arrival name is blank', () => {
    expect(seatNames([{ key: 'a', name: 'Ann' }], { a: '  ' }, {}).get('a')).toBe('Ann')
  })
})
