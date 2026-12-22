// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_STORIES } from '@retroboard/domain'
import type { StoryView } from '../app/poker/client'
import PokerStories from '../app/components/poker/PokerStories.vue'

enableAutoUnmount(afterEach)

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /></div>',
}
const ExportAction = {
  props: ['kind', 'label', 'build', 'direct'],
  template: '<button class="exp" :data-kind="kind" @click="$emit(\'built\', build())" />',
  emits: ['built'],
}

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('reactive', reactive)
})

const story = (id: string, over: Partial<StoryView> = {}): StoryView => ({
  id,
  title: `Story ${id}`,
  key: null,
  type: null,
  prior: null,
  current: false,
  estimate: null,
  rounds: 1,
  ...over,
})

const mountStories = (stories: StoryView[], over: Record<string, unknown> = {}) =>
  mount(PokerStories, {
    props: { open: true, stories, moderator: true, ...over },
    global: { components: { Icon, BaseDialog, ExportAction } },
  })
type W = ReturnType<typeof mountStories>
const t = (w: W, id: string) => w.get(`[data-testid="${id}"]`)

describe('PokerStories as a reader', () => {
  it('shows an empty list and the read-only hint, and relays closing', () => {
    const w = mountStories([], { moderator: false })
    expect(w.find('[data-testid="poker-stories-empty"]').exists()).toBe(true)
    expect(w.find('[data-testid="poker-story-add"]').exists()).toBe(false)
    expect(w.findAll('.hint')).toHaveLength(2)
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('shows the details of each story without tools and does not select', async () => {
    const w = mountStories(
      [
        story('a', {
          key: 'ABC-1',
          type: 'Bug',
          prior: '3',
          current: true,
          estimate: '5',
          rounds: 2,
        }),
        story('b', { key: 'ABC-2' }),
      ],
      { moderator: false },
    )
    const [first, second] = w.findAll('[data-testid="poker-story"]')
    expect(first!.get('.row-pick').element.tagName).toBe('DIV')
    expect(first!.get('.row-pick').attributes('aria-current')).toBe('true')
    expect(first!.find('[data-testid="poker-story-type"]').text()).toBe('Bug')
    expect(first!.find('[data-testid="poker-story-prior"]').exists()).toBe(true)
    expect(first!.find('[data-testid="poker-story-now"]').exists()).toBe(true)
    expect(first!.find('[data-testid="poker-story-estimate"]').exists()).toBe(true)
    expect(first!.find('.muted:not([data-testid])').exists()).toBe(true)
    expect(first!.find('.tools').exists()).toBe(false)
    expect(second!.get('.key').text()).toBe('ABC-2')
    await first!.get('.row-pick').trigger('click')
    expect(w.emitted('select')).toBeUndefined()
  })
  it('links a key to the room site and leaves it plain without one', () => {
    const linked = mountStories([story('a', { key: 'ABC-1' })], { site: 'https://x.atlassian.net' })
    const a = linked.get('[data-testid="poker-story-link"]')
    expect(a.attributes('href')).toContain('ABC-1')
    expect(linked.find('.row-pick .key').exists()).toBe(false)
    const plain = mountStories([story('a', { key: 'ABC-1' }), story('b')], { site: null })
    expect(plain.find('[data-testid="poker-story-link"]').exists()).toBe(false)
    expect(plain.find('.row-pick .key').exists()).toBe(true)
  })
})

describe('PokerStories as the moderator', () => {
  it('selects, moves, edits and removes', async () => {
    const w = mountStories([story('a', { key: 'ABC-1' }), story('b')])
    const [one, two] = w.findAll('[data-testid="poker-story"]')
    await one!.get('[data-testid="poker-story-select"]').trigger('click')
    expect(w.emitted('select')).toEqual([['a']])
    expect(one!.get('[data-testid="poker-story-up"]').attributes('disabled')).toBeDefined()
    expect(two!.get('[data-testid="poker-story-down"]').attributes('disabled')).toBeDefined()
    await one!.get('[data-testid="poker-story-down"]').trigger('click')
    await two!.get('[data-testid="poker-story-up"]').trigger('click')
    expect(w.emitted('move')).toEqual([
      ['a', 1],
      ['b', 0],
    ])
    await two!.get('[data-testid="poker-story-remove"]').trigger('click')
    expect(w.emitted('remove')).toEqual([['b']])
  })
  it('edits the title and key, then saves, with the key null when emptied', async () => {
    const w = mountStories([story('a', { key: 'ABC-1' })])
    await t(w, 'poker-story-edit').trigger('click')
    await t(w, 'poker-story-edit-title').setValue('New')
    await t(w, 'poker-story-edit-key').setValue(' ')
    await w.get('form.edit').trigger('submit')
    expect(w.emitted('edit')).toEqual([['a', 'New', null]])
    expect(w.find('form.edit').exists()).toBe(false)
  })
  it('keeps the key it was given and edits a story with no key', async () => {
    const w = mountStories([story('a')])
    await t(w, 'poker-story-edit').trigger('click')
    expect((t(w, 'poker-story-edit-key').element as HTMLInputElement).value).toBe('')
    await t(w, 'poker-story-edit-key').setValue('ABC-7')
    await w.get('form.edit').trigger('submit')
    expect(w.emitted('edit')).toEqual([['a', 'Story a', 'ABC-7']])
  })
  it('refuses a bad key or an empty title and can cancel', async () => {
    const w = mountStories([story('a')])
    await t(w, 'poker-story-edit').trigger('click')
    await t(w, 'poker-story-edit-key').setValue('nope nope')
    expect(t(w, 'poker-story-edit-key').attributes('aria-invalid')).toBe('true')
    expect(t(w, 'poker-story-save').attributes('disabled')).toBeDefined()
    await w.get('form.edit').trigger('submit')
    await t(w, 'poker-story-edit-key').setValue('')
    await t(w, 'poker-story-edit-title').setValue('  ')
    await w.get('form.edit').trigger('submit')
    expect(w.emitted('edit')).toBeUndefined()
    await w.get('form.edit .row button[type="button"]').trigger('click')
    expect(w.find('form.edit').exists()).toBe(false)
    ;(w.vm as unknown as { save: () => void }).save()
    expect(w.emitted('edit')).toBeUndefined()
  })
  it('adds a story and ignores a blank one', async () => {
    const w = mountStories([])
    await w.get('form.add').trigger('submit')
    expect(w.emitted('add')).toBeUndefined()
    await t(w, 'poker-story-title').setValue('Login')
    await w.get('form.add').trigger('submit')
    expect(w.emitted('add')).toEqual([['Login']])
    expect((t(w, 'poker-story-title').element as HTMLInputElement).value).toBe('')
  })
  it('pastes a list and ignores a blank one', async () => {
    const w = mountStories([])
    await w.findAll('form.add')[1]!.trigger('submit')
    expect(w.emitted('paste')).toBeUndefined()
    await t(w, 'poker-story-paste').setValue('a\nb')
    await w.findAll('form.add')[1]!.trigger('submit')
    expect(w.emitted('paste')).toEqual([['a\nb']])
  })
  it('opens the importers and the hand-off only once an estimate was kept', async () => {
    const without = mountStories([story('a')])
    expect(without.find('[data-testid="poker-back-menu"]').exists()).toBe(false)
    await t(without, 'poker-import-open').trigger('click')
    await t(without, 'poker-retro-open').trigger('click')
    expect(without.emitted('importJira')).toHaveLength(1)
    expect(without.emitted('fromRetro')).toHaveLength(1)
    const withEstimate = mountStories([story('a', { estimate: '3' })])
    await t(withEstimate, 'poker-back-menu').trigger('click')
    expect(withEstimate.emitted('toRetro')).toHaveLength(1)
  })
  it('says when the list is full and offers no add', () => {
    const many = Array.from({ length: MAX_STORIES }, (_, i) => story(`s${i}`))
    const w = mountStories(many)
    expect(w.find('[data-testid="poker-stories-full"]').exists()).toBe(true)
    expect(w.find('[data-testid="poker-story-add"]').exists()).toBe(false)
  })
})

describe('PokerStories Jira copy', () => {
  it('offers the decided stories with a key, under the mapped field name', () => {
    const w = mountStories([story('a', { key: 'ABC-1', estimate: '5' }), story('b', { key: 'ABC-2' })], {
      field: 'Points',
    })
    expect(w.find('[data-testid="poker-jira-copy"]').exists()).toBe(true)
    expect(w.get('.jira .hint').text()).toContain('Points')
    const csv = w.findAllComponents(ExportAction)[1]!
    const file = (csv.props('build') as () => { name: string; content: string; mime: string })()
    expect(file.mime).toBe('text/csv')
    expect(file.name).toMatch(/^poker-estimates.*\.csv$/)
    expect(file.content).toContain('ABC-1')
    expect(file.content).not.toContain('ABC-2')
    const clip = (w.findAllComponents(ExportAction)[0]!.props('build') as () => Record<string, unknown>)()
    expect(clip.done).toBeTruthy()
  })
  it('falls back to Story Points and hides the block without a decided keyed story', async () => {
    const w = mountStories([story('a', { key: 'ABC-1', estimate: '5' })])
    expect(w.get('.jira .hint').text()).toContain('Story Points')
    const none = mountStories([story('a', { estimate: '5' }), story('b', { key: 'ABC-2' })])
    await nextTick()
    expect(none.find('[data-testid="poker-jira-copy"]').exists()).toBe(false)
  })
})
