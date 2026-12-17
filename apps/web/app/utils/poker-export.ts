import { buildPokerSession, estimatesOnly, type PokerSession, unkeyed } from '@retroboard/application'
import {
  toPokerAgents,
  toPokerCsv,
  toPokerDocHtml,
  toPokerJson,
  toPokerMarkdown,
  toPokerSlack,
  toPokerText,
  toPokerTsv,
} from '@retroboard/exporters/poker'
import { td } from '~/i18n'
import { pt } from '~/poker/strings'
import type { PokerKey } from '~/poker/strings'

/** What the Export dialog loads the first time it shows a room: the writers and the poker words stay out of the entry of every page (change poker-in-retroboard, task 4.2). */
export {
  buildPokerSession,
  estimatesOnly,
  pt,
  toPokerAgents,
  toPokerCsv,
  toPokerDocHtml,
  toPokerJson,
  toPokerMarkdown,
  toPokerSlack,
  toPokerText,
  toPokerTsv,
  unkeyed,
}

/** What a poker room hands the Export dialog (change poker-in-retroboard, task 4.2): the session built on demand, so a card by person is read only when asked for. */
export interface PokerExportSource {
  readonly title: string
  /** The estimate field name of the room, or Story Points. */
  readonly field: string
  build(voters: boolean): PokerSession
}

/** The poker words live with the poker pages, the report's shell words in the shared dictionary. */
export const pokerLabels = (key: string, params?: Record<string, string | number>): string =>
  key.startsWith('poker.') ? pt(key as PokerKey, params) : td(key, params)

/** The keys the exporters of `@retroboard/exporters` ask for by name (they build the session files and the report); `poker-export.test.ts` keeps this list whole. */
export const EXPORTER_KEYS: readonly PokerKey[] = [
  'poker.export.deck',
  'poker.export.estimate',
  'poker.export.rounds',
  'poker.export.consensus',
  'poker.export.verdict',
  'poker.export.story',
  'poker.export.none',
  'poker.export.round',
  'poker.export.roundsN',
  'poker.export.total',
  'poker.export.count',
  'poker.export.participants',
  'poker.export.status.parked',
  'poker.export.status.split',
  'poker.report.title',
  'poker.report.participants',
  'poker.report.estimated',
  'poker.report.rounds',
  'poker.report.total',
  'poker.report.estimates',
  'poker.report.trend',
  'poker.report.parked',
  'poker.report.noneParked',
  'poker.report.cards',
  'poker.summary.item',
  'poker.summary.empty',
  'poker.verdict.all',
  'poker.verdict.strong',
  'poker.verdict.some',
  'poker.verdict.none',
  'poker.verdict.split',
  'poker.verdict.known',
  'poker.verdict.info',
]

/** The words of a destination's hint and how-to that a room says in its own way (the board's talk of actions and a podium). */
export const say = (id: string): string | null =>
  (
    ({
      'hint.files': () => pt('poker.export.hint.files'),
      'hint.report': () => pt('poker.export.hint.report'),
      'hint.jira': () => pt('poker.export.hint.jira'),
      'hint.sheets': () => pt('poker.export.hint.sheets'),
      'how.docs': () => pt('poker.export.how.docs'),
      'how.sheets': () => pt('poker.export.how.sheets'),
      'how.slack': () => pt('poker.export.how.slack'),
    }) as Record<string, (() => string) | undefined>
  )[id]?.() ?? null
