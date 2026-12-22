import { describe, expect, it } from 'vitest'
import { seatLayout } from '~/poker/table'

const cellsOf = (count: number, phone: boolean) => {
  const l = seatLayout(count, phone)
  return { l, taken: l.cells.map((c) => Array.from({ length: c.span }, (_, k) => `${c.col + k},${c.row}`)) }
}

describe('the rectangular table', () => {
  for (const phone of [false, true]) {
    it(`gives each of 1 to 20 seats its own cell inside the grid (${phone ? 'phone' : 'wide'})`, () => {
      for (let n = 1; n <= 20; n++) {
        const { l, taken } = cellsOf(n, phone)
        expect(l.cells).toHaveLength(n)
        const flat = taken.flat()
        expect(new Set(flat).size).toBe(flat.length)
        for (const c of l.cells) {
          expect(c.col).toBeGreaterThanOrEqual(1)
          expect(c.col + c.span - 1).toBeLessThanOrEqual(l.cols)
          expect(c.row).toBeGreaterThanOrEqual(1)
          expect(c.row).toBeLessThanOrEqual(l.rows)
        }
      }
    })
    it(`keeps the person at the bottom centre and the table free of seats (${phone ? 'phone' : 'wide'})`, () => {
      for (let n = 2; n <= 20; n++) {
        const l = seatLayout(n, phone)
        const me = l.cells[0]!
        expect(me.row).toBe(l.rows)
        expect(me.col + (me.span - 1) / 2).toBe((l.cols + 1) / 2)
        const [c0, c1] = l.felt.col.split(' / ').map(Number) as [number, number]
        const [r0, r1] = l.felt.row.split(' / ').map(Number) as [number, number]
        for (const c of l.cells) {
          const inside = c.col >= c0 && c.col < c1 && c.row >= r0 && c.row < r1
          expect(inside).toBe(false)
        }
      }
    })
  }
  it('sits the others clockwise: left side going up, then the top, then the right side going down', () => {
    const l = seatLayout(8, false)
    const [, a, b, ...rest] = l.cells
    expect(a!.col).toBe(1)
    expect(b!.col).toBe(1)
    expect(b!.row).toBeLessThan(a!.row)
    expect(rest.at(-1)!.col).toBe(l.cols)
  })
  it('keeps a phone table short: three rows up to nine seats, the overflow in rows of four on top', () => {
    expect(seatLayout(6, true).rows).toBe(3)
    expect(seatLayout(9, true).rows).toBe(3)
    expect(seatLayout(12, true).rows).toBe(5)
    expect(seatLayout(14, true).cells.filter((c) => c.row === 1)).toHaveLength(4)
    expect(seatLayout(2, true).cells[1]).toEqual({ col: 1, row: 2, span: 1 })
  })
  it('handles an empty room', () => {
    expect(seatLayout(0, false).cells).toHaveLength(1)
  })
})
