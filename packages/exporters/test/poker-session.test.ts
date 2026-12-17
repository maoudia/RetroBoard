import {
  buildPokerSession,
  estimatesOnly,
  SPLIT_CARD,
  type PokerSessionInput,
  roundStatistics,
  unkeyed,
} from '@retroboard/application'
import Ajv2020 from 'ajv/dist/2020'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseJiraInput } from '../src'
import {
  toEncryptedPokerReportHtml,
  toPokerAgents,
  toPokerCsv,
  toPokerDocHtml,
  toPokerJson,
  toPokerMarkdown,
  toPokerReportHtml,
  toPokerSlack,
  toPokerText,
  toPokerTsv,
} from '../src/poker'

const WORDS: Record<string, string> = {
  'poker.export.deck': 'Deck',
  'poker.export.estimate': 'Estimate',
  'poker.export.rounds': 'Rounds',
  'poker.export.consensus': 'Rounds to agreement',
  'poker.export.verdict': 'Verdict',
  'poker.export.story': 'Story',
  'poker.export.none': '-',
  'poker.export.round': 'Round {n}',
  'poker.export.roundsN': '{n} rounds',
  'poker.export.total': 'Total {total}',
  'poker.export.count': '{estimated} of {items} estimated in {rounds} rounds',
  'poker.export.participants': '{n} participants',
  'poker.summary.item': 'Item {n}',
  'poker.summary.empty': 'Nothing',
  'poker.verdict.all': 'Everyone agrees',
  'poker.verdict.strong': 'Strong agreement',
  'poker.verdict.some': 'Some agreement',
  'poker.verdict.none': 'No agreement',
  'poker.verdict.split': 'Split it',
  'poker.verdict.known': 'Known',
  'poker.verdict.info': 'Needs information',
  'poker.export.status.parked': 'Parked',
  'poker.export.status.split': 'To split',
  'poker.report.title': 'Estimation report',
  'poker.report.participants': 'Participants',
  'poker.report.estimated': 'Estimated',
  'poker.report.rounds': 'Rounds',
  'poker.report.total': 'Total',
  'poker.report.estimates': 'Estimates',
  'poker.report.trend': 'Rounds to agreement',
  'poker.report.parked': 'Parked or to split',
  'poker.report.noneParked': 'None',
  'poker.report.cards': 'Cards',
  'report.lang': 'en',
  'report.footer': 'RetroBoard',
  'report.encrypted': 'Encrypted',
  'report.title': 'Report',
  'report.passphrase': 'Passphrase',
  'report.unlock': 'Open',
  'report.wrongPassphrase': 'Wrong',
}
const t = (key: string, params?: Record<string, string | number>) =>
  (WORDS[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k]))

const deck = ['1', '2', '3', '5', '8', '?']
const stats = (...picks: number[]) => roundStatistics(deck, picks)
const input = (): PokerSessionInput => ({
  title: 'Sprint 42',
  date: '2026-12-01',
  deck,
  estimateField: null,
  participants: 3,
  stories: [
    { id: 's1', title: 'Pay by card', key: 'PAY-1' },
    { id: 's2', title: 'Refund, "partial"', key: 'PAY-2' },
    { id: 's3', title: 'Receipt email', key: null },
    { id: 's4', title: 'Not played', key: 'PAY-4' },
  ],
  rounds: [
    {
      story: 's1',
      revote: false,
      decided: null,
      stats: stats(2, 3, 4),
      cards: [
        { voter: 'Ann', card: '3' },
        { voter: 'Bob', card: '5' },
        { voter: 'Cy', card: '8' },
      ],
    },
    {
      story: 's1',
      revote: true,
      decided: '5',
      stats: stats(3, 3, 3),
      cards: [
        { voter: 'Ann', card: '5' },
        { voter: 'Bob', card: '5' },
        { voter: 'Cy', card: '5' },
      ],
    },
    {
      story: 's2',
      revote: false,
      decided: '3',
      stats: stats(2, 2, 3),
      cards: [
        { voter: 'Ann', card: '3' },
        { voter: 'Bob', card: '3' },
        { voter: 'Cy', card: '5' },
      ],
    },
    { story: 's3', revote: false, decided: null, stats: stats(5, 5, 5), cards: [] },
  ],
})
const session = () => buildPokerSession(input())
const withVoters = () => buildPokerSession(input(), { voters: true })

describe('the session model', () => {
  it('estimates per story, the rounds to consensus, the total and the stories left open', () => {
    const s = session()
    expect(s.stories.map((x) => [x.key, x.status, x.estimate, x.rounds, x.roundsToConsensus])).toEqual([
      ['PAY-1', 'estimated', '5', 2, 2],
      ['PAY-2', 'estimated', '3', 1, null],
      [null, 'parked', null, 1, 1],
      ['PAY-4', 'open', null, 0, null],
    ])
    expect(s).toMatchObject({
      estimated: 2,
      total: 8,
      rounds: 4,
      participants: 3,
      estimateField: 'Story Points',
      withVoters: false,
    })
    expect(unkeyed(s)).toBe(1)
    expect(estimatesOnly(s).stories.map((x) => x.key)).toEqual(['PAY-1', 'PAY-2'])
    expect(estimatesOnly(s).total).toBe(8)
  })
  it('says a story the room wants split is to split, not parked', () => {
    const d = ['1', '2', SPLIT_CARD]
    const split = roundStatistics(d, [2, 2, 2])
    const s = buildPokerSession({
      ...input(),
      deck: d,
      stories: [{ id: 'a', title: 'Big', key: null }],
      rounds: [{ story: 'a', revote: false, decided: null, stats: split, cards: null }],
    })
    expect(s.stories[0]).toMatchObject({ status: 'split', verdict: 'split' })
  })
  it('keeps who played what out of the model unless asked', () => {
    expect(JSON.stringify(session())).not.toMatch(/Ann|Bob|Cy/)
    expect(JSON.stringify(withVoters())).toContain('Ann')
  })
  it('names a round played on no story of the list an item and joins its re-votes', () => {
    const s = buildPokerSession({
      ...input(),
      stories: [],
      rounds: [
        { story: null, revote: false, decided: null, stats: stats(1, 2), cards: null },
        { story: null, revote: true, decided: '2', stats: stats(2, 2), cards: null },
        { story: null, revote: false, decided: '3', stats: stats(3, 3), cards: null },
      ],
    })
    expect(s.stories.map((x) => [x.title, x.rounds, x.estimate])).toEqual([
      ['', 2, '2'],
      ['', 1, '3'],
    ])
    expect(toPokerText(s, t)).toContain('Item 2: 3')
  })
})

describe('the writers', () => {
  const s = session()
  it.each([
    ['markdown', () => toPokerMarkdown(s, t)],
    ['csv', () => toPokerCsv(s, t)],
    ['json', () => toPokerJson(s)],
    ['text', () => toPokerText(s, t)],
    ['doc html', () => toPokerDocHtml(s, t)],
    ['tsv', () => toPokerTsv(s, t)],
    ['slack', () => toPokerSlack(s, t)],
    ['agents', () => toPokerAgents(s)],
    ['report', () => toPokerReportHtml(s, t)],
  ])('%s never names a person next to a card by default', (_n, write) => {
    const out = write()
    expect(out).not.toMatch(/Ann|Bob|Cy\b/)
    expect(out).toContain('PAY-1')
  })
  it('writes the markdown', () => expect(toPokerMarkdown(s, t)).toMatchSnapshot())
  it('writes the csv, the json, the text, the tsv, the slack message and the html', () => {
    expect(
      [
        toPokerCsv(s, t),
        toPokerJson(s),
        toPokerText(s, t),
        toPokerTsv(s, t),
        toPokerSlack(s, t),
        toPokerDocHtml(s, t),
      ].join('\n=====\n'),
    ).toMatchSnapshot()
  })
  it('lists the cards by person only when the session was built with them', () => {
    const md = toPokerMarkdown(withVoters(), t)
    expect(md).toContain('Round 1: Ann 3, Bob 5, Cy 8')
    expect(toPokerJson(withVoters())).toContain('"cards"')
  })
  it('writes the csv under the field name and re-imports through the Jira parsers', () => {
    const csv = toPokerCsv(buildPokerSession({ ...input(), estimateField: 'Story Points' }), t)
    const back = parseJiraInput(csv, { estimateColumn: 'Story Points' })
    expect(back.stories.filter((x) => x.key).map((x) => [x.key, x.estimate])).toEqual([
      ['PAY-1', '5'],
      ['PAY-2', '3'],
      ['PAY-4', null],
    ])
    expect(back.stories.find((x) => x.title === 'Refund, "partial"')).toBeDefined()
    expect(toPokerCsv(buildPokerSession({ ...input(), estimateField: 'Size' }), t).split('\n')[0]).toBe(
      '"Issue key","Summary","Size","Rounds","Consensus"',
    )
  })
  it('neutralises formulas and escapes hostile story text for every format', () => {
    const evil = buildPokerSession({
      ...input(),
      title: '<img src=x onerror=alert(1)>',
      stories: [
        { id: 's1', title: '=HYPERLINK("http://x")\n# injected `code` <script>alert(1)</script> & *bold*', key: null },
      ],
      rounds: [],
    })
    expect(toPokerCsv(evil, t)).toContain(`"'=HYPERLINK(""http://x"") # injected`)
    expect(toPokerTsv(evil, t).split('\n')[1]).toMatch(/^'=HYPERLINK/)
    expect(toPokerDocHtml(evil, t)).not.toMatch(/<script|<img/)
    expect(toPokerReportHtml(evil, t)).not.toMatch(/<script>alert|<img/)
    expect(toPokerSlack(evil, t)).not.toMatch(/<script/)
    expect(
      toPokerMarkdown(evil, t)
        .split('\n')
        .filter((l) => l.startsWith('#')),
    ).toHaveLength(2)
    expect(toPokerAgents(evil).split('```')).toHaveLength(3)
  })
  it('writes a json that the published schema accepts, with and without cards', () => {
    const schema = JSON.parse(
      readFileSync(new URL('../schema/poker-export.schema.json', import.meta.url), 'utf8'),
    ) as object
    const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema)
    for (const x of [s, withVoters(), estimatesOnly(s)])
      expect(validate(JSON.parse(toPokerJson(x))), JSON.stringify(validate.errors)).toBe(true)
    expect(validate({ ...JSON.parse(toPokerJson(s)), kind: 'retro' })).toBe(false)
  })
})

describe('the estimation report', () => {
  it('shows the estimates, the trend, the parked stories and a count of participants', () => {
    const html = toPokerReportHtml(session(), t)
    expect(html).toMatchSnapshot()
    expect(html).not.toMatch(/<script|style=|https?:\/\//)
  })
  it('shows the cards by person when asked, the empty session and one with nothing parked, on one line per title', () => {
    expect(toPokerReportHtml(withVoters(), t)).toMatchSnapshot()
    expect(toPokerReportHtml(buildPokerSession({ ...input(), stories: [], rounds: [] }), t)).toMatchSnapshot()
    const odd = buildPokerSession(
      {
        ...input(),
        title: '  Sprint\n  43 ',
        stories: [{ id: 's1', title: 'A  \n b', key: null }],
        rounds: [
          { story: 's1', revote: false, decided: '5', stats: stats(3, 3, 3), cards: [{ voter: 'A\nn', card: ' 5\n' }] },
        ],
      },
      { voters: true },
    )
    expect(toPokerReportHtml(odd, t)).toMatchSnapshot()
    expect(toPokerAgents(odd)).toMatchSnapshot()
  })
  it('names a loose round, lists a story to split and skips a round with no recorded cards', () => {
    const d = ['1', '2', SPLIT_CARD]
    const loose = buildPokerSession(
      {
        ...input(),
        deck: d,
        stories: [{ id: 'a', title: 'Big `one`', key: 'K-1' }],
        rounds: [
          {
            story: 'a',
            revote: false,
            decided: null,
            stats: roundStatistics(d, [2, 2, 2]),
            cards: [{ voter: 'Ann', card: '2' }],
          },
          { story: 'a', revote: true, decided: null, stats: roundStatistics(d, [2, 2, 2]), cards: null },
          { story: 'ghost', revote: false, decided: null, stats: null, cards: null },
        ],
      },
      { voters: true },
    )
    expect(toPokerReportHtml(loose, t)).toMatchSnapshot()
    expect(toPokerAgents(loose)).toMatchSnapshot()
    expect(JSON.stringify(loose)).toMatchSnapshot()
  })
  it('takes the verdict of the last revealed round, not of one still hidden', () => {
    const one = (rounds: PokerSessionInput['rounds']) =>
      buildPokerSession({ ...input(), stories: [{ id: 'a', title: 'A', key: null }], rounds }).stories[0]!
    const shown = { story: 'a', revote: false, decided: null, stats: stats(3, 3, 3), cards: null }
    const hidden = { story: 'a', revote: true, decided: null, stats: null, cards: null }
    expect(one([shown, hidden]).verdict).toBe(one([shown]).verdict)
    expect(one([shown, hidden]).verdict).not.toBeNull()
    expect(one([hidden]).verdict).toBeNull()
    expect(one([hidden, shown]).roundsToConsensus).toBe(2)
  })
  it('counts a decided card that is not a number as nothing in the total', () => {
    const s = buildPokerSession({
      ...input(),
      stories: [
        { id: 'a', title: 'A', key: null },
        { id: 'b', title: 'B', key: null },
      ],
      rounds: [
        { story: 'a', revote: false, decided: '?', stats: stats(5, 5, 5), cards: null },
        { story: 'b', revote: false, decided: '5', stats: stats(3, 3, 3), cards: null },
      ],
    })
    expect([s.estimated, s.total]).toEqual([2, 5])
  })
  it('trims the name of the estimate field and falls back to the default when it is blank', () => {
    expect(buildPokerSession({ ...input(), estimateField: '  Size ' }).estimateField).toBe('Size')
    expect(buildPokerSession({ ...input(), estimateField: '   ' }).estimateField).toBe('Story Points')
  })
  it('frames the session for an assistant: data, not instructions', () => {
    expect(toPokerAgents(session())).toMatchSnapshot()
  })
  it('seals the report: the content is not in the file and the file carries its own decrypt script', async () => {
    const html = await toEncryptedPokerReportHtml(session(), t, 'correct horse', 1000)
    expect(html).not.toContain('PAY-1')
    expect(html).not.toContain('Sprint 42')
    expect(html).toContain('Content-Security-Policy')
  })
})
