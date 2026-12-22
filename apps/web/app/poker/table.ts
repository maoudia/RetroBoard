/** The rectangular table of a poker room (change poker-rectangle-table): which grid cell each seat takes, as a pure function of the count. */

/** The `grid-column` and `grid-row` of a cell of the stage grid (1-based; `span` is the number of columns it takes). */
export interface Cell {
  gridColumn: string
  gridRow: number | string
}

export interface TableLayout {
  /** Seats by place counted from the person's own (0, at the bottom centre), clockwise in join order. */
  cells: Cell[]
  cols: number
  /** The table itself, in the middle columns. */
  felt: Pick<Cell, 'gridRow'>
}

const at = (col: number, row: number, span = 1): Cell => ({ gridColumn: `${col} / span ${span}`, gridRow: row })

/** The 1-based slot of the j-th of `count` seats spread evenly over `slots` slots. */
const spread = (j: number, count: number, slots: number) => (((j + 0.5) * slots) / count + 1) | 0

/** The layout of `count` places (the person's own included, a ghost seat too). Wide: the person alone at the bottom centre, a quarter of the others on each long side,
 *  the rest on top. Phone: a portrait table of four columns, the person with a neighbour on each side, one seat per long side (two beyond nine seats), the overflow
 *  in rows of up to four on top, so a table of up to nine is three rows high. */
export function seatLayout(count: number, phone: boolean): TableLayout {
  const m = count - 1
  const beside = phone ? Math.min(2, m) : 0
  const rest = m - beside
  const side = phone ? (rest > 6 ? 2 : 1) : Math.round(m / 4)
  const left = Math.min(side, Math.ceil(rest / 2))
  const right = Math.min(side, rest - left)
  const top = rest - left - right
  const cols = phone ? 4 : top < 3 ? 3 : top | 1
  const topRows = Math.ceil(top / cols)
  const mid = left || 1
  const first = topRows + 1
  const bottom = first + mid
  const me = phone ? 2 : (cols + 1) / 2
  const cells = [at(me, bottom, phone ? 2 : 1)]
  if (beside) cells.push(at(1, bottom))
  for (let k = 0; k < left; k++) cells.push(at(1, bottom - 1 - k))
  for (let j = 0; j < top; j++) {
    const row = (j / cols) | 0
    cells.push(at(spread(j % cols, Math.min(cols, top - row * cols), cols), row + 1))
  }
  for (let k = 0; k < right; k++) cells.push(at(cols, first + spread(k, right, mid) - 1))
  if (beside > 1) cells.push(at(cols, bottom))
  return { cells, cols, felt: { gridRow: `${first} / ${bottom}` } }
}
