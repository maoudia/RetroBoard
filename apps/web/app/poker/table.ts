/** The rectangular table of a poker room (change poker-rectangle-table): which grid cell each seat takes, as a pure function of the count. */

/** A cell of the stage grid, 1-based; `span` is the number of columns it takes. */
export interface SeatCell {
  col: number
  row: number
  span: number
}

export interface TableLayout {
  /** Seats by place counted from the person's own (0, at the bottom centre), clockwise in join order. */
  cells: SeatCell[]
  cols: number
  rows: number
  /** The grid lines of the table itself, as `grid-column` and `grid-row` values. */
  felt: { col: string; row: string }
}

/** The 1-based slot of the j-th of `count` seats spread evenly over `slots` slots. */
const spread = (j: number, count: number, slots: number) => Math.floor(((j + 0.5) * slots) / count) + 1

/** Wide: the person alone at the bottom centre, the others a quarter on each long side, the rest on top. Up to 20 seats. */
function wideLayout(m: number): TableLayout {
  const side = Math.round(m / 4)
  const top = m - 2 * side
  const cols = Math.max(3, top % 2 ? top : top + 1)
  const mid = Math.max(1, side)
  const topRows = top > 0 ? 1 : 0
  const first = topRows + 1
  const cells: SeatCell[] = [{ col: (cols + 1) / 2, row: topRows + mid + 1, span: 1 }]
  for (let k = 0; k < side; k++) cells.push({ col: 1, row: first + mid - 1 - (spread(k, side, mid) - 1), span: 1 })
  for (let j = 0; j < top; j++) cells.push({ col: spread(j, top, cols), row: 1, span: 1 })
  for (let k = 0; k < side; k++) cells.push({ col: cols, row: first + spread(k, side, mid) - 1, span: 1 })
  return { cells, cols, rows: topRows + mid + 1, felt: { col: `2 / ${cols}`, row: `${first} / ${first + mid}` } }
}

/** Phone: a portrait table of four columns, the table in the two middle ones. The bottom row holds the person with a neighbour on each side, the long sides two seats
 *  each, then rows of up to four on top, so a table of eight is four rows high and one of six three. */
function phoneLayout(m: number): TableLayout {
  const beside = Math.min(2, m)
  const rest = m - beside
  const cap = rest <= 6 ? 1 : 2
  const left = Math.min(cap, Math.ceil(rest / 2))
  const right = Math.min(cap, rest - left)
  const top = rest - left - right
  const topRows = Math.ceil(top / 4)
  const mid = Math.max(1, left)
  const first = topRows + 1
  const bottom = topRows + mid + 1
  const cells: SeatCell[] = [{ col: 2, row: bottom, span: 2 }]
  if (beside > 0) cells.push({ col: 1, row: bottom, span: 1 })
  for (let k = 0; k < left; k++) cells.push({ col: 1, row: first + mid - 1 - k, span: 1 })
  for (let j = 0; j < top; j++) {
    const row = Math.floor(j / 4)
    const inRow = Math.min(4, top - row * 4)
    const at = j - row * 4
    cells.push(inRow === 1 ? { col: 2, row: row + 1, span: 2 } : { col: spread(at, inRow, 4), row: row + 1, span: 1 })
  }
  for (let k = 0; k < right; k++) cells.push({ col: 4, row: first + spread(k, right, mid) - 1, span: 1 })
  if (beside > 1) cells.push({ col: 4, row: bottom, span: 1 })
  return { cells, cols: 4, rows: bottom, felt: { col: '2 / 4', row: `${first} / ${first + mid}` } }
}

/** The layout of `count` places (the person's own included, a ghost seat too) on a phone or a larger screen. */
export const seatLayout = (count: number, phone: boolean): TableLayout =>
  phone ? phoneLayout(Math.max(0, count - 1)) : wideLayout(Math.max(0, count - 1))
