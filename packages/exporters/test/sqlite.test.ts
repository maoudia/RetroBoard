import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { Snapshot } from '@retroboard/domain'
import { boardTables, SQLITE_SCHEMA_VERSION, type SqlTable, toRepoSnippet, toSqlite, writeSqlite } from '../src'

/** Opens the bytes with SQLite itself, which is the judge of the file format. */
function open<T>(bytes: Uint8Array, read: (db: DatabaseSync) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'rb-sqlite-'))
  const path = join(dir, 'board.sqlite')
  writeFileSync(path, bytes)
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return read(db)
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
const all = (db: DatabaseSync, sql: string) =>
  db
    .prepare(sql)
    .all()
    .map((r) => ({ ...r }))
const check = (db: DatabaseSync) => expect(all(db, 'PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }])
const date = new Date('2026-12-09T10:00:00.000Z')

const snapshot = {
  settings: { title: 'Sprint 42' },
  columns: [
    { id: 'c1', title: 'Went well' },
    { id: 'c2', title: 'À améliorer' },
  ],
  groups: [{ id: 'g1', columnId: 'c2', title: null, votes: 2, ups: null, downs: null }],
  notes: [
    { id: 'n1', columnId: 'c1', text: 'It\'s "fine" 👍\nsecond line', votes: 3, author: 'Alice' },
    { id: 'n2', columnId: 'c2', groupId: 'g1', text: 'Slow CI', votes: null, author: null },
  ],
  actions: [{ id: 'a1', text: 'Cache the build', owner: '', status: 'todo', due: '2026-12-20' }],
} as unknown as Snapshot

describe('SQLite export (change export-destinations-v2)', () => {
  it('opens in SQLite with its tables, text intact', () => {
    open(toSqlite(snapshot, date), (db) => {
      check(db)
      expect(all(db, 'PRAGMA user_version')).toEqual([{ user_version: SQLITE_SCHEMA_VERSION }])
      expect(all(db, 'SELECT title, exported_at FROM board')).toEqual([
        { title: 'Sprint 42', exported_at: date.toISOString() },
      ])
      expect(all(db, 'SELECT id, title, position FROM columns ORDER BY position')).toEqual([
        { id: 'c1', title: 'Went well', position: 0 },
        { id: 'c2', title: 'À améliorer', position: 1 },
      ])
      expect(all(db, "SELECT text, group_id, author FROM notes WHERE id = 'n1'")).toEqual([
        { text: 'It\'s "fine" 👍\nsecond line', group_id: null, author: 'Alice' },
      ])
      // Hidden counts give no vote row.
      expect(all(db, 'SELECT target_id, target_kind, votes, ups FROM votes ORDER BY target_id')).toEqual([
        { target_id: 'g1', target_kind: 'group', votes: 2, ups: null },
        { target_id: 'n1', target_kind: 'note', votes: 3, ups: null },
      ])
      expect(all(db, 'SELECT text, status, due, carried_from FROM actions')).toEqual([
        { text: 'Cache the build', status: 'todo', due: '2026-12-20', carried_from: null },
      ])
    })
  })

  it('keeps the published schema (bump SQLITE_SCHEMA_VERSION and docs/export-sqlite.md when it changes)', () => {
    open(toSqlite(snapshot, date), (db) => {
      expect(all(db, 'SELECT sql FROM sqlite_master').map((r) => r.sql)).toMatchInlineSnapshot(`
        [
          "CREATE TABLE "board" ("title" TEXT, "exported_at" TEXT)",
          "CREATE TABLE "columns" ("id" TEXT, "title" TEXT, "position" INTEGER)",
          "CREATE TABLE "groups" ("id" TEXT, "column_id" TEXT, "title" TEXT)",
          "CREATE TABLE "notes" ("id" TEXT, "column_id" TEXT, "group_id" TEXT, "text" TEXT, "author" TEXT)",
          "CREATE TABLE "votes" ("target_id" TEXT, "target_kind" TEXT, "votes" INTEGER, "ups" INTEGER, "downs" INTEGER)",
          "CREATE TABLE "actions" ("id" TEXT, "text" TEXT, "owner" TEXT, "status" TEXT, "due" TEXT, "carried_from" TEXT)",
        ]
      `)
    })
    expect(SQLITE_SCHEMA_VERSION).toBe(1)
    expect(boardTables(snapshot, date).map((t) => t.name)).toEqual([
      'board',
      'columns',
      'groups',
      'notes',
      'votes',
      'actions',
    ])
  })

  it('writes many rows over several levels of pages, long texts on overflow pages, and every integer', () => {
    // Sizes around the local/overflow limits of a 4096-byte page, and well past it.
    const sizes = [0, 1, 488, 489, 4000, 4054, 4061, 4062, 4600, 8200, 100_000]
    const rows = Array.from({ length: 20_000 }, (_, i) => [
      i === 7 ? -5 : i,
      i < sizes.length ? 'x'.repeat(sizes[i]!) : `row ${i}`,
    ])
    const table: SqlTable = {
      name: 't',
      columns: [
        ['n', 'INTEGER'],
        ['s', 'TEXT'],
      ],
      rows,
    }
    open(writeSqlite([table, { name: 'empty', columns: [['n', 'INTEGER']], rows: [] }]), (db) => {
      check(db)
      expect(all(db, 'SELECT count(*) AS c, sum(n) AS s FROM t')).toEqual([
        { c: 20_000, s: rows.reduce((n, r) => n + (r[0] as number), 0) },
      ])
      expect(
        db
          .prepare('SELECT length(s) AS l FROM t LIMIT ?')
          .all(sizes.length)
          .map((r) => r.l),
      ).toEqual(sizes)
      expect(all(db, 'SELECT count(*) AS c FROM empty')).toEqual([{ c: 0 }])
    })
  })

  const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
  const one = (name: string, values: string[], column = 's'): SqlTable => ({
    name,
    columns: [[column, 'TEXT']],
    rows: values.map((v) => [v]),
  })

  it('writes the same bytes for the same board: the header and the pages are pinned (SQLite itself judges them above)', () => {
    expect(sha(toSqlite(snapshot, date))).toMatchInlineSnapshot(
      `"459071eac16024bfbb0f8febbdb39e23c5dceed8a4632bbd9a562629b11de376"`,
    )
    // A thousand one-row leaves: several interior pages and a root above them.
    const deep = writeSqlite([
      one(
        't',
        Array.from({ length: 1000 }, (_, i) => `${i}`.padEnd(3000, 'x')),
      ),
    ])
    open(deep, (db) => {
      check(db)
      expect(all(db, 'SELECT count(*) AS c FROM t')).toEqual([{ c: 1000 }])
    })
    expect(sha(deep)).toMatchInlineSnapshot(`"e2d654e938a21f6078ac11b4350588343cb5dba4b943911048e54f77c7570814"`)
  })

  it('fills a page to its last byte, and spills a payload exactly at the format limits', () => {
    // Four cells of 1,020 bytes and their pointers are the whole room of a leaf: page 1 and that leaf.
    expect(
      writeSqlite([
        one(
          't',
          Array.from({ length: 4 }, () => 'x'.repeat(1014)),
        ),
      ]),
    ).toHaveLength(2 * 4096)
    // Payloads of 4061 (all local), 4062 and 8153 (the largest remainder that stays local).
    const edges = writeSqlite([one('t', ['x'.repeat(4058), 'x'.repeat(4059), 'x'.repeat(8150)])])
    open(edges, (db) => {
      check(db)
      expect(
        db
          .prepare('SELECT length(s) AS l FROM t')
          .all()
          .map((r) => r.l),
      ).toEqual([4058, 4059, 8150])
    })
    expect(sha(edges)).toMatchInlineSnapshot(`"ff0bfcb7920f9190c9ccb50fe3c56d1d2d2bba51096217b89c0f21f39a606f85"`)
  })

  it('writes record headers around the size where their own length takes two bytes', () => {
    for (const width of [125, 126, 127, 128]) {
      const columns = Array.from({ length: width }, (_, i) => [`c${i}`, 'INTEGER'] as const)
      open(writeSqlite([{ name: 'wide', columns, rows: [columns.map(() => 1)] }]), (db) => {
        check(db)
        expect(all(db, `SELECT c${width - 1} AS last FROM wide`)).toEqual([{ last: 1 }])
      })
    }
  })

  it('quotes names, and refuses a schema that does not fit its page', () => {
    open(writeSqlite([one('a "b"', ['v'], 'c "d"')]), (db) =>
      expect(all(db, `SELECT "c ""d""" AS v FROM "a ""b"""`)).toEqual([{ v: 'v' }]),
    )
    const named = (length: number) => () => writeSqlite([one('t'.repeat(length), []), one('u', [])])
    const longest = 1297
    expect(named(longest)).not.toThrow()
    expect(named(longest + 1)).toThrow('schema too large for one page')
  })

  it('keeps group titles and up and down counts', () => {
    const board = {
      ...snapshot,
      groups: [{ id: 'g1', columnId: 'c2', title: 'CI', votes: 1, ups: 3, downs: 2 }],
    } as unknown as Snapshot
    const tables = boardTables(board, date)
    expect(tables.find((t) => t.name === 'groups')!.rows).toEqual([['g1', 'c2', 'CI']])
    expect(tables.find((t) => t.name === 'votes')!.rows).toContainEqual(['g1', 'group', 1, 3, 2])
    expect(boardTables(snapshot, date).find((t) => t.name === 'groups')!.rows).toEqual([['g1', 'c2', '']])
  })

  it('writes an action with no due date, and where a carried one came from', () => {
    const board = {
      ...snapshot,
      actions: [{ id: 'a2', text: 'Pair', owner: 'Bob', status: 'doing', carriedFrom: 'Sprint 41' }],
    } as unknown as Snapshot
    expect(boardTables(board, date).find((t) => t.name === 'actions')!.rows).toEqual([
      ['a2', 'Pair', 'Bob', 'doing', null, 'Sprint 41'],
    ])
  })

  it('gives the git commands, with the file as one argument', () => {
    expect(toRepoSnippet('sprint-42-2026-12-09.md')).toBe(
      [
        'git switch -c retro/sprint-42-2026-12-09',
        'git add -- sprint-42-2026-12-09.md',
        'git commit -m "Add sprint-42-2026-12-09.md"',
        'git push -u origin retro/sprint-42-2026-12-09',
        'gh pr create --fill',
        '',
      ].join('\n'),
    )
    const hostile = toRepoSnippet('a b;$(rm).md')
    expect(hostile).toContain("git add -- 'a b;$(rm).md'")
    expect(hostile).toContain('git commit -m "Add a-b-rm-.md"')
    expect(toRepoSnippet("it's.md")).toContain("git add -- 'it'\\''s.md'")
  })
})
