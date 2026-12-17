import { describe, expect, it } from 'vitest'
import type { AttentionNotification } from '@retroboard/application'
import { en } from '@retroboard/i18n'
import { notifyText } from '../app/utils/notify-text'

const t = (key: never, p: Record<string, string | number> = {}) =>
  String((en as Record<string, string>)[key as string]).replace(/\{(\w+)\}/g, (_, k: string) => String(p[k]))
const note = (over: Partial<AttentionNotification>): AttentionNotification => ({
  tag: 'retroboard-idea',
  category: 'idea',
  titleKey: 'attention.cat.idea.title',
  count: 1,
  ...over,
})

describe('notifyText', () => {
  it('is generic by default: the column, never the idea', () => {
    expect(notifyText(note({ column: 'Start' }), t)).toEqual({ title: 'New idea in Start', body: '' })
  })
  it('groups a burst into one counted line', () => {
    expect(notifyText(note({ count: 10, column: 'Start' }), t)).toEqual({
      title: 'New idea in Start',
      body: '10 new ideas',
    })
  })
  it('adds who at the names level and the text at the full level', () => {
    expect(notifyText(note({ who: 'Alice' }), t).body).toBe('From Alice')
    expect(notifyText(note({ who: 'Alice', text: 'Ship it' }), t).body).toBe('From Alice - Ship it')
    expect(notifyText(note({ text: 'Ship it' }), t).body).toBe('Ship it')
  })
  it('has a title and a counted line for every category', async () => {
    const { ATTENTION_CATEGORIES } = await import('@retroboard/application')
    for (const c of ATTENTION_CATEGORIES) {
      expect(en).toHaveProperty([`${c.labelKey}.title`])
      expect(en).toHaveProperty([`${c.labelKey}.many`])
    }
  })
})
