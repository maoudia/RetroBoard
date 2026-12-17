/**
 * The board as a SQLite database file (change export-destinations-v2), written in the browser by a small writer of the
 * published file format (https://www.sqlite.org/fileformat2.html): table b-trees only, no index, no WebAssembly, no
 * dependency and no change to the Content-Security-Policy. Pure; the schema is versioned in `PRAGMA user_version` and
 * documented in docs/export-sqlite.md.
 */
import type { Snapshot } from '@retroboard/domain'

export const SQLITE_SCHEMA_VERSION = 1

export type SqlValue = string | number | null
export interface SqlTable {
  name: string
  columns: readonly (readonly [name: string, type: 'TEXT' | 'INTEGER'])[]
  rows: readonly (readonly SqlValue[])[]
}

const PAGE = 4096
/** Offset of the b-tree header on page 1, after the database header. */
const FIRST = 100
const MAX_LOCAL = PAGE - 35
const MIN_LOCAL = Math.floor(((PAGE - 12) * 32) / 255) - 23
const utf8 = new TextEncoder()

/** SQLite's variable-length integer, for values below 2^53. */
function varint(value: number): number[] {
  const out = [value % 128]
  for (let rest = Math.floor(value / 128); rest > 0; rest = Math.floor(rest / 128)) out.unshift((rest % 128) | 0x80)
  return out
}

const be = (value: number, bytes: number): number[] =>
  Array.from({ length: bytes }, (_, i) => Math.floor(value / 2 ** (8 * (bytes - 1 - i))) & 0xff)

/** Serial type and body of one value. Integers are the vote counts and positions: never negative below -2^31. */
function serial(value: SqlValue): { type: number; body: ArrayLike<number> } {
  if (value === null) return { type: 0, body: [] }
  if (typeof value === 'string') {
    const body = utf8.encode(value)
    return { type: 13 + 2 * body.length, body }
  }
  if (value === 0 || value === 1) return { type: 8 + value, body: [] }
  return { type: 4, body: be(value, 4) } // floor and mask give the two's complement of a negative
}

function record(row: readonly SqlValue[]): Uint8Array {
  const fields = row.map(serial)
  const types = fields.flatMap((f) => varint(f.type))
  // The header size counts itself.
  const size = types.length + varint(types.length + 1).length
  const head = [...varint(size), ...types]
  const out = new Uint8Array(head.length + fields.reduce((n, f) => n + f.body.length, 0))
  out.set(head)
  let at = head.length
  for (const f of fields) {
    out.set(f.body, at)
    at += f.body.length
  }
  return out
}

/** Pages of the file, numbered from 1. */
class Pages {
  readonly list: Uint8Array[] = []
  add(): { no: number; page: Uint8Array } {
    const page = new Uint8Array(PAGE)
    this.list.push(page)
    return { no: this.list.length, page }
  }
}

/** One cell of a table leaf: the payload, with what does not fit chained on overflow pages. */
function leafCell(pages: Pages, rowid: number, payload: Uint8Array): Uint8Array {
  const size = payload.length
  // What stays on the leaf, by the format's rule. Up to MAX_LOCAL the remainder is the size itself, so everything stays.
  const k = MIN_LOCAL + ((size - MIN_LOCAL) % (PAGE - 4))
  const local = k <= MAX_LOCAL ? k : MIN_LOCAL
  let next = 0
  let previous: Uint8Array | null = null
  for (let at = local; at < size; at += PAGE - 4) {
    const { no, page } = pages.add()
    page.set(payload.subarray(at, at + PAGE - 4), 4)
    if (previous) previous.set(be(no, 4))
    else next = no
    previous = page
  }
  const head = [...varint(size), ...varint(rowid)]
  const cell = new Uint8Array(head.length + local + (next ? 4 : 0))
  cell.set(head)
  cell.set(payload.subarray(0, local), head.length)
  if (next) cell.set(be(next, 4), head.length + local)
  return cell
}

/** Writes a b-tree page: the header, the cell pointers, and the cells from the end of the page. */
function fill(page: Uint8Array, offset: number, type: 5 | 13, cells: readonly Uint8Array[], rightmost?: number): void {
  const header = type === 5 ? 12 : 8
  let end = PAGE
  cells.forEach((cell, i) => {
    end -= cell.length
    page.set(cell, end)
    page.set(be(end, 2), offset + header + 2 * i)
  })
  page.set([type, 0, 0, ...be(cells.length, 2), ...be(end, 2), 0], offset)
  if (rightmost !== undefined) page.set(be(rightmost, 4), offset + 8)
}

/** Cells split into pages, each cell costing its length and a two-byte pointer. */
function pack<T>(items: readonly T[], length: (item: T) => number, room: number): T[][] {
  const groups: T[][] = [[]]
  let used = 0
  for (const item of items) {
    const cost = length(item) + 2
    if (used + cost > room && groups.at(-1)!.length) {
      groups.push([])
      used = 0
    }
    groups.at(-1)!.push(item)
    used += cost
  }
  return groups
}

/** The b-tree of a table, built from the leaves up; returns its root page. */
function btree(pages: Pages, rows: readonly (readonly SqlValue[])[]): number {
  const cells = rows.map((row, i) => ({ rowid: i + 1, cell: leafCell(pages, i + 1, record(row)) }))
  let level = pack(cells, (c) => c.cell.length, PAGE - 8).map((group) => {
    const { no, page } = pages.add()
    fill(
      page,
      0,
      13,
      group.map((c) => c.cell),
    )
    return { no, max: group.at(-1)?.rowid ?? 0 }
  })
  while (level.length > 1) {
    // An interior cell is a child page and its largest rowid; the last child of a page is its right-most pointer.
    level = pack(level, (child) => 4 + varint(child.max).length, PAGE - 12).map((group) => {
      const { no, page } = pages.add()
      fill(
        page,
        0,
        5,
        group.slice(0, -1).map((c) => new Uint8Array([...be(c.no, 4), ...varint(c.max)])),
        group.at(-1)!.no,
      )
      return { no, max: group.at(-1)!.max }
    })
  }
  return level[0]!.no
}

const quote = (name: string): string => `"${name.replaceAll('"', '""')}"`

export function writeSqlite(tables: readonly SqlTable[], userVersion = SQLITE_SCHEMA_VERSION): Uint8Array {
  const pages = new Pages()
  const first = pages.add()
  const schema = tables.map((table) => {
    const root = btree(pages, table.rows)
    const sql = `CREATE TABLE ${quote(table.name)} (${table.columns.map(([name, type]) => `${quote(name)} ${type}`).join(', ')})`
    return leafCell(pages, tables.indexOf(table) + 1, record(['table', table.name, table.name, root, sql]))
  })
  // The schema is one leaf on page 1: a handful of short statements.
  if (schema.reduce((n, c) => n + c.length + 2, 0) > PAGE - FIRST - 8) throw new Error('schema too large for one page')
  fill(first.page, FIRST, 13, schema)
  const count = pages.list.length
  const head = first.page
  head.set(utf8.encode('SQLite format 3\0'))
  head.set(be(PAGE, 2), 16)
  head.set([1, 1, 0, 64, 32, 32], 18)
  head.set(be(1, 4), 24)
  head.set(be(count, 4), 28)
  head.set(be(1, 4), 40) // schema cookie
  head.set(be(4, 4), 44) // schema format
  head.set(be(1, 4), 56) // UTF-8
  head.set(be(userVersion, 4), 60)
  head.set(be(1, 4), 92) // version-valid-for, the change counter
  head.set(be(3_045_000, 4), 96)
  const out = new Uint8Array(count * PAGE)
  pages.list.forEach((page, i) => out.set(page, i * PAGE))
  return out
}

/** The tables of a board: what the viewer sees, so hidden vote counts and anonymous authors stay null or empty. */
export function boardTables(s: Snapshot, exportedAt: Date): SqlTable[] {
  const items = [...s.notes.map((n) => ['note', n] as const), ...s.groups.map((g) => ['group', g] as const)]
  return [
    {
      name: 'board',
      columns: [
        ['title', 'TEXT'],
        ['exported_at', 'TEXT'],
      ],
      rows: [[s.settings.title, exportedAt.toISOString()]],
    },
    {
      name: 'columns',
      columns: [
        ['id', 'TEXT'],
        ['title', 'TEXT'],
        ['position', 'INTEGER'],
      ],
      rows: s.columns.map((c, i) => [c.id, c.title, i]),
    },
    {
      name: 'groups',
      columns: [
        ['id', 'TEXT'],
        ['column_id', 'TEXT'],
        ['title', 'TEXT'],
      ],
      rows: s.groups.map((g) => [g.id, g.columnId, g.title ?? '']),
    },
    {
      name: 'notes',
      columns: [
        ['id', 'TEXT'],
        ['column_id', 'TEXT'],
        ['group_id', 'TEXT'],
        ['text', 'TEXT'],
        ['author', 'TEXT'],
      ],
      rows: s.notes.map((n) => [n.id, n.columnId, n.groupId ?? null, n.text, n.author ?? null]),
    },
    {
      name: 'votes',
      columns: [
        ['target_id', 'TEXT'],
        ['target_kind', 'TEXT'],
        ['votes', 'INTEGER'],
        ['ups', 'INTEGER'],
        ['downs', 'INTEGER'],
      ],
      rows: items
        .filter(([, x]) => x.votes !== null)
        .map(([kind, x]) => [x.id, kind, x.votes, x.ups ?? null, x.downs ?? null]),
    },
    {
      name: 'actions',
      columns: [
        ['id', 'TEXT'],
        ['text', 'TEXT'],
        ['owner', 'TEXT'],
        ['status', 'TEXT'],
        ['due', 'TEXT'],
        ['carried_from', 'TEXT'],
      ],
      rows: s.actions.map((a) => [a.id, a.text, a.owner, a.status, a.due ?? null, a.carriedFrom ?? null]),
    },
  ]
}

export const toSqlite = (s: Snapshot, exportedAt: Date): Uint8Array => writeSqlite(boardTables(s, exportedAt))
