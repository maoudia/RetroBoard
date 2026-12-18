import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The reuse matrix of the change poker-in-retroboard (task 8.4): the counts the proposal states, the numbering, and the
 * tasks each row names, all read from the files so the document cannot drift from the task list.
 */
const root = join(__dirname, '..', '..', '..', 'openspec', 'changes')
const archive = existsSync(join(root, 'archive')) ? readdirSync(join(root, 'archive')) : []
const dir = existsSync(join(root, 'poker-in-retroboard'))
  ? join(root, 'poker-in-retroboard')
  : join(
      root,
      'archive',
      archive
        .filter((d) => d.endsWith('-poker-in-retroboard'))
        .sort()
        .at(-1) ?? 'none',
    )
const read = (f: string) => readFileSync(join(dir, f), 'utf8')

const design = read('design.md')
const section = design.slice(design.indexOf('## The reuse matrix'), design.indexOf('## Shared components reused'))
const rows = section
  .split('\n')
  .filter((l) => /^\| \d+ \|/.test(l))
  .map((l) => l.split('|').map((c) => c.trim()))
const tasks = new Set([...read('tasks.md').matchAll(/^- \[[ x]\] (\d+\.\d+) /gm)].map((m) => m[1]))

describe('the reuse matrix of poker-in-retroboard', () => {
  it('has the rows, verdicts and areas the proposal states', () => {
    const proposal = read('proposal.md')
    const [, total, reused, adapted, na] =
      /(\d+) rows in 10 areas: (\d+) reused as they are, (\d+) reused with a named adaptation, (\d+) not applicable/.exec(
        proposal,
      )!
    expect(rows).toHaveLength(Number(total))
    const verdicts = (v: string) => rows.filter((r) => r[5] === v).length
    expect([verdicts('R'), verdicts('A'), verdicts('N')]).toEqual([Number(reused), Number(adapted), Number(na)])
    expect(section.match(/^### [A-J]\. /gm)).toHaveLength(10)
  })

  it('numbers its rows from 1 without a gap or a repeat', () => {
    expect(rows.map((r) => Number(r[1]))).toEqual(rows.map((_, i) => i + 1))
  })

  it('names, in each row, tasks that exist in tasks.md ("-" only where nothing is built)', () => {
    for (const r of rows) {
      const named = r[r.length - 2]!
      if (named === '-') continue
      for (const id of named.split(',').map((s) => s.trim()))
        expect(tasks.has(id), `row ${r[1]}: task ${id}`).toBe(true)
    }
    expect(rows.filter((r) => r[r.length - 2] === '-').every((r) => r[5] === 'R' || r[5] === 'N')).toBe(true)
  })
})
