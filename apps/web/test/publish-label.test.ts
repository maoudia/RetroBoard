import { describe, expect, it } from 'vitest'
import { en, fr, translate, type Locale } from '@retroboard/i18n'
import { publishLabel } from '../app/utils/publish-label'

const tr = (locale: Locale) =>
  ((key: string, p?: Record<string, string | number>) => translate(locale, key, p)) as never
const label = (locale: Locale, e: Parameters<typeof publishLabel>[0]) => publishLabel(e, tr(locale))

describe('publishLabel (change publish-announcements)', () => {
  it('names the author, the count and the column, with plural forms', () => {
    expect(label('en', { name: 'Alex', column: 'Wish List', count: 4 })).toBe('Alex published 4 ideas to Wish List')
    expect(label('en', { name: 'Alex', column: 'Wish List', count: 1 })).toBe('Alex published 1 idea to Wish List')
    expect(label('fr', { name: 'Alex', column: 'Souhaits', count: 4 })).toBe('Alex a publié 4 idées dans Souhaits')
    expect(label('fr', { name: 'Alex', column: 'Souhaits', count: 1 })).toBe('Alex a publié 1 idée dans Souhaits')
  })
  it('says Someone when the author shows no name', () => {
    expect(label('en', { name: null, column: 'Wish List', count: 2 })).toBe('Someone published 2 ideas to Wish List')
    expect(label('fr', { column: 'Souhaits', count: 2 })).toBe("Quelqu'un a publié 2 idées dans Souhaits")
  })
  it('is one summary line for a crowd', () => {
    expect(label('en', { people: 6, count: 23 })).toBe('6 people published 23 ideas')
    expect(label('fr', { people: 6, count: 23 })).toBe('6 personnes ont publié 23 idées')
  })
  it('has every key in both languages', () => {
    for (const k of [
      'activity.published.one',
      'activity.published.other',
      'activity.publishedMany.one',
      'activity.publishedMany.other',
      'setup.publish',
      'options.publish',
      'profile.announcePublish',
    ]) {
      expect((en as Record<string, string>)[k], k).toBeTruthy()
      expect((fr as Record<string, string>)[k], k).toBeTruthy()
    }
  })
})
