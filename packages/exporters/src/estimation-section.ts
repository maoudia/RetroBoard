/**
 * The estimation of a board in the destinations (change board-estimation-phase, task 5.2): a count line, then one line per ticket with its
 * estimate or its state and the rounds it took. Pure; nothing here knows who played which card (the report never holds it). Each writer gives
 * back nothing for a board that never estimated, so the destinations need no branch.
 */
import type { ReportEstimation } from '@retroboard/application'
import { estimationCounts, type ReportLabels } from './report-html'

type Ticket = ReportEstimation['tickets'][number]

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const name = (k: Ticket) => oneLine(`${k.key ?? ''} ${k.title}`)
const outcome = (t: ReportLabels, k: Ticket) => k.estimate ?? t(`estimate.state.${k.state}`)

export function estimationPlain(e: ReportEstimation | undefined, t: ReportLabels): string[] {
  if (!e) return []
  return [
    t('report.estimation'),
    estimationCounts(e, t),
    ...e.tickets.map((k) => `- ${name(k)} | ${outcome(t, k)} | ${k.rounds}`),
    '',
  ]
}

export function estimationSlack(
  e: ReportEstimation | undefined,
  t: ReportLabels,
  esc: (s: string) => string,
): string[] {
  if (!e) return []
  return [
    '',
    `*${esc(t('report.estimation'))}*`,
    esc(estimationCounts(e, t)),
    ...e.tickets.map((k) => `- ${esc(name(k))}: ${esc(outcome(t, k))}`),
  ]
}

/** A blank row, then a header and a row per ticket. */
export function estimationRows(e: ReportEstimation | undefined, t: ReportLabels): (string | number)[][] {
  if (!e) return []
  return [
    [],
    [
      t('estimate.export.col.ticket'),
      t('estimate.export.col.title'),
      t('estimate.export.col.estimate'),
      t('report.estimation.rounds'),
    ],
    ...e.tickets.map((k) => [k.key ?? '', k.title, outcome(t, k), k.rounds]),
  ]
}

/** The lines of the Markdown of a board: a heading and the table of its tickets. */
export function estimationMarkdown(
  e: ReportEstimation | null | undefined,
  heading: string,
  table: (rows: ReportEstimation['tickets']) => string,
): string[] {
  return e ? ['', `## ${heading}`, '', table(e.tickets).trimEnd()] : []
}
