import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** The reuse matrix of `poker-in-retroboard` cannot change without its counts (task 8.4): numbering, verdicts and the tasks the rows name. */
const dir = join(__dirname, '..', '..', '..', 'openspec', 'changes', 'archive', '2026-12-19-poker-in-retroboard')
const design = readFileSync(join(dir, 'design.md'), 'utf8')
const tasks = readFileSync(join(dir, 'tasks.md'), 'utf8')

const matrix = design.slice(design.indexOf('## The reuse matrix'), design.indexOf('### Counts'))
const rows = matrix
  .split('\n')
  .filter((l) => /^\| \d+ \|/.test(l))
  .map((l) => l.split('|').map((c) => c.trim()))
  // ['', '#', feature, where, today, verdict, what, task, '']
  .map((c) => ({ n: Number(c[1]), verdict: c[c.length - 4]!, tasks: c[c.length - 2]! }))
const areas = matrix.split('\n').filter((l) => /^### [A-J]\. /.test(l))
const taskIds = new Set([...tasks.matchAll(/^- \[[ x]\] (\d+\.\d+) /gm)].map((m) => m[1]!))

describe('the reuse matrix', () => {
  const counts = design.match(
    /(\d+) features in (\d+) areas \(A to J\): (\d+) reused as they are.*?, (\d+) reused with a named adaptation.*? and (\d+) not applicable/,
  )
  it('states its counts', () => expect(counts).not.toBeNull())
  it('has the stated number of rows and areas', () => {
    expect(rows).toHaveLength(Number(counts![1]))
    expect(areas).toHaveLength(Number(counts![2]))
  })
  it('numbers its rows 1 to n without a gap or a repeat', () => {
    expect(rows.map((r) => r.n)).toEqual(rows.map((_, i) => i + 1))
  })
  it('has the stated count of each verdict, and no other verdict', () => {
    const of = (v: string) => rows.filter((r) => r.verdict === v).length
    expect([of('R'), of('A'), of('N')]).toEqual([Number(counts![3]), Number(counts![4]), Number(counts![5])])
  })
  it('names only tasks that exist in tasks.md, and a task for every adaptation', () => {
    for (const r of rows) {
      if (r.tasks === '-') continue
      for (const id of r.tasks.split(',').map((t) => t.trim()))
        expect(taskIds.has(id), `row ${r.n}: task ${id}`).toBe(true)
    }
    for (const r of rows.filter((x) => x.verdict === 'A')) expect(r.tasks, `row ${r.n}`).not.toBe('-')
  })
})

describe('"What this replaces"', () => {
  it('is amended in the older changes: each replaced text names this change', () => {
    const archive = join(dir, '..')
    const read = (c: string, f: string) => readFileSync(join(archive, c, f), 'utf8')
    const v2 = read('2026-11-28-poker-design-v2', 'design.md')
    for (const h of ['K5. Invite in a sheet', 'K6. Short copy', 'K7. Results', 'K10. Start page', 'K11. Themes'])
      expect(
        v2
          .slice(v2.indexOf(`### ${h}`))
          .split('\n')
          .slice(0, 4)
          .join('\n'),
        h,
      ).toContain('poker-in-retroboard')
    const sp = '2026-12-17-scrum-poker'
    expect(read(sp, 'proposal.md')).toContain('poker-in-retroboard')
    for (const t of ['2.1', '2.2', '6.1', '6.2'])
      expect(
        read(sp, 'tasks.md')
          .split('\n')
          .find((l) => l.startsWith(`- [x] ${t} `)),
        t,
      ).toContain('poker-in-retroboard')
    expect(read(sp, 'design.md')).toContain('poker-in-retroboard')
    expect(existsSync(join(archive, sp))).toBe(true)
  })
})
