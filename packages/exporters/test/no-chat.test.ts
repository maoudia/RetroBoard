import { describe, expect, it } from 'vitest'
import { buildReport } from '@retroboard/application'
import { buildSnapshot } from '@retroboard/domain'
import { alice, harness } from '@retroboard/testkit'
import {
  toActionsCsv,
  toAgentsBundle,
  toCsv,
  toDocHtml,
  toJson,
  toMarkdown,
  toPlainText,
  toRagJsonl,
  toRagMarkdown,
  toReportHtml,
  toSheetsTsv,
  toSlack,
} from '../src'

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}(${Object.values(params).join(',')})` : key
const SECRETS = ['kept chat words', 'first draft words', 'edited chat words', 'removed chat words']

// Change chat-message-controls: the chat is not board content, so no report or exporter may carry it, removed or not.
describe('no exporter carries chat text', () => {
  it('leaves kept, edited and removed messages out of the report and every export', () => {
    const h = harness()
    h.run({ t: 'board.init', templateId: 'start-stop-continue', themeId: 'studio', title: 'Sprint 42' })
    h.run({ t: 'note.add', columnId: h.col(0), text: 'Slow CI' })
    h.run({ t: 'action.add', text: 'Cache deps', owner: 'Ana' })
    h.run({ t: 'chat.post', text: SECRETS[0]! })
    h.run({ t: 'chat.post', text: SECRETS[1]! })
    h.run({ t: 'chat.post', text: SECRETS[3]! })
    const [, second, third] = h.state.chat!
    h.run({ t: 'chat.edit', id: second!.id, text: SECRETS[2]! })
    h.run({ t: 'chat.delete', id: third!.id })
    const s = buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
    expect(s.chat!.length).toBe(3) // the guard is real: the snapshot does hold the chat
    const date = new Date('2026-11-02T00:00:00Z')
    const r = buildReport(s, date)
    const outputs = [
      toMarkdown(s, { date, labels: t }),
      toCsv(s, t),
      toJson(s),
      toActionsCsv(s),
      toRagJsonl(s, date),
      toRagMarkdown(s, date),
      JSON.stringify(r),
      toReportHtml(r, t),
      toDocHtml(r, t),
      toPlainText(r, t),
      toSlack(r, t),
      toSheetsTsv(r, t),
      toAgentsBundle(r),
    ]
    for (const out of outputs) for (const text of SECRETS) expect(out).not.toContain(text)
  })
})
