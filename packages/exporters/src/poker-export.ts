/**
 * The summary of a poker session out (change scrum-poker, task 6.1): Markdown, CSV, JSON and a copyable text card. Pure and language-agnostic:
 * the words come in `PokerWords`. The CSV has the columns Jira's CSV import maps by name (`Issue key`, `Summary`, then the estimate field).
 */
import { csvCell } from './csv'

/** One line of the summary: a story (or an item with no story), its estimate and how many rounds it took. */
export interface PokerRow {
  readonly key: string | null
  readonly title: string
  readonly estimate: string | null
  readonly rounds: number
  readonly roundsToConsensus: number | null
}
export interface PokerSummaryInput {
  readonly title: string
  readonly date: Date
  readonly rows: readonly PokerRow[]
  readonly total: number
}
export interface PokerWords {
  readonly story: string
  readonly estimate: string
  readonly rounds: string
  readonly consensus: string
  readonly total: string
  readonly none: string
  /** The name of the estimate column of the CSV (the field a Jira import maps it to). */
  readonly field: string
}

const oneLine = (s: string): string =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
const label = (r: PokerRow): string => oneLine(r.key ? `${r.key} ${r.title}` : r.title)
const day = (d: Date): string => d.toISOString().slice(0, 10)

export function pokerToMarkdown(s: PokerSummaryInput, w: PokerWords): string {
  const cell = (v: string): string => v.replace(/[\\|]/g, '\\$&')
  const lines = [
    `# ${oneLine(s.title)}`,
    '',
    `_${day(s.date)}_`,
    '',
    `| ${w.story} | ${w.estimate} | ${w.rounds} | ${w.consensus} |`,
    '| --- | --- | ---: | ---: |',
  ]
  for (const r of s.rows)
    lines.push(
      `| ${cell(label(r))} | ${cell(r.estimate ?? '-')} | ${r.rounds || '-'} | ${r.roundsToConsensus ?? w.none} |`,
    )
  lines.push('', `**${w.total}: ${s.total}**`)
  return lines.join('\n') + '\n'
}

export function pokerToCsv(s: PokerSummaryInput, w: PokerWords): string {
  const rows = [
    ['Issue key', 'Summary', w.field, w.rounds],
    ...s.rows.map((r) => [r.key ?? '', r.title, r.estimate ?? '', r.rounds ? String(r.rounds) : '']),
  ]
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

export function pokerToJson(s: PokerSummaryInput): string {
  return JSON.stringify(
    {
      title: s.title,
      date: day(s.date),
      total: s.total,
      stories: s.rows.map((r) => ({
        key: r.key,
        title: r.title,
        estimate: r.estimate,
        rounds: r.rounds,
        roundsToConsensus: r.roundsToConsensus,
      })),
    },
    null,
    2,
  )
}

/** A card to paste in a chat or a ticket: one line per story, the estimate first. */
export function pokerToText(s: PokerSummaryInput, w: PokerWords): string {
  return (
    [oneLine(s.title), ...s.rows.map((r) => `${r.estimate ?? '-'}  ${label(r)}`), `${w.total}: ${s.total}`].join('\n') +
    '\n'
  )
}
