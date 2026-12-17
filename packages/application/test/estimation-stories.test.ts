import { STORY_BATCH_BYTES, STORY_BATCH_MAX, STORY_TITLE_MAX } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { parseStoryList, storyBatches } from '../src'

describe('the story list parser', () => {
  it('reads one story per line, in order, and skips blank lines', () => {
    expect(parseStoryList('Pay by card\n\n  \nLog in\r\nReset password\rExport')).toEqual([
      { title: 'Pay by card' },
      { title: 'Log in' },
      { title: 'Reset password' },
      { title: 'Export' },
    ])
  })

  it('is empty for nothing', () => {
    expect(parseStoryList('')).toEqual([])
    expect(parseStoryList(' \n \t\n')).toEqual([])
  })

  it('recognises a tracker key at the start of a line, with any separator, and keeps it out of the title', () => {
    expect(parseStoryList('PAY-123: Pay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('PAY-123 - Pay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('PAY-123 – Pay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('PAY-123 — Pay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('PAY-123\tPay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('PAY-123 Pay by card')).toEqual([{ key: 'PAY-123', title: 'Pay by card' }])
    expect(parseStoryList('A1-9 short')).toEqual([{ key: 'A1-9', title: 'short' }])
  })

  it('names a story by its key when the line is only a key', () => {
    expect(parseStoryList('PAY-123')).toEqual([{ key: 'PAY-123', title: 'PAY-123' }])
    expect(parseStoryList('PAY-123:')).toEqual([{ key: 'PAY-123', title: 'PAY-123' }])
  })

  it('does not take a lookalike for a key', () => {
    for (const line of [
      'pay-123 lower case',
      'PAY123 no dash',
      'PAY-abc letters',
      'P-1 one letter',
      'ABCDEFGHIJK-1 too long',
      'PAY-12345678 too many digits',
      'Fix PAY-1 later',
    ]) {
      expect(parseStoryList(line)).toEqual([{ title: line }])
    }
  })

  it('drops a bullet or a number before the story', () => {
    expect(parseStoryList('- one\n* two\n+ three\n• four\n1. five\n12) six\n- PAY-1: seven')).toEqual([
      { title: 'one' },
      { title: 'two' },
      { title: 'three' },
      { title: 'four' },
      { title: 'five' },
      { title: 'six' },
      { key: 'PAY-1', title: 'seven' },
    ])
  })

  it('keeps a leading dash that is not a bullet and a number that is part of the title', () => {
    expect(parseStoryList('-no space')).toEqual([{ title: '-no space' }])
    expect(parseStoryList('2024 plan')).toEqual([{ title: '2024 plan' }])
    expect(parseStoryList('1234. too many digits')).toEqual([{ title: '1234. too many digits' }])
  })

  it('puts the spaces of a title in order and cuts a long one instead of dropping the line', () => {
    expect(parseStoryList('  a \t  b   c ')).toEqual([{ title: 'a b c' }])
    const [story] = parseStoryList('x'.repeat(500))
    expect([...story!.title]).toHaveLength(STORY_TITLE_MAX)
  })

  it('cuts a long title by characters, not by code units', () => {
    const [story] = parseStoryList('😀'.repeat(STORY_TITLE_MAX + 5))
    expect([...story!.title]).toHaveLength(STORY_TITLE_MAX)
    expect(story!.title.endsWith('😀')).toBe(true)
  })
})

describe('the story list parser, edges', () => {
  it('reads a bullet and a key after leading spaces, and a bullet needs its space', () => {
    expect(parseStoryList('   - one')).toStrictEqual([{ title: 'one' }])
    expect(parseStoryList('  \t PAY-1: x')).toStrictEqual([{ key: 'PAY-1', title: 'x' }])
    expect(parseStoryList('123. a\n1.no space\n-x\n+1')).toStrictEqual([
      { title: 'a' },
      { title: '1.no space' },
      { title: '-x' },
      { title: '+1' },
    ])
    expect(parseStoryList('a - b\nsee 1. x')).toStrictEqual([{ title: 'a - b' }, { title: 'see 1. x' }])
  })

  it('takes any spacing around the separator of a key, and no separator inside a word', () => {
    expect(parseStoryList('PAY-1 : x\nPAY-1:x\nPAY-1 -x\nPAY-1- x')).toStrictEqual([
      { key: 'PAY-1', title: 'x' },
      { key: 'PAY-1', title: 'x' },
      { key: 'PAY-1', title: 'x' },
      { key: 'PAY-1', title: 'x' },
    ])
    expect(parseStoryList('PAY-1abc\nPAY-1.5 x\nPAY-1_x')).toStrictEqual([
      { title: 'PAY-1abc' },
      { title: 'PAY-1.5 x' },
      { title: 'PAY-1_x' },
    ])
    expect(parseStoryList('A12345678-1234567 x\nAB-1')).toStrictEqual([
      { key: 'A12345678-1234567', title: 'x' },
      { key: 'AB-1', title: 'AB-1' },
    ])
  })

  it('leaves a story without a key as a title alone, and ends a cut title on a letter', () => {
    expect(parseStoryList('just words')).toStrictEqual([{ title: 'just words' }])
    expect(parseStoryList(`${'x'.repeat(STORY_TITLE_MAX - 1)} y`)).toStrictEqual([
      { title: 'x'.repeat(STORY_TITLE_MAX - 1) },
    ])
  })
})

describe('story batches', () => {
  const story = (i: number, pad = 0) => ({ id: `s${i}`, title: `Story ${i}${'x'.repeat(pad)}` })

  it('makes no batch of nothing, and one batch of a short list', () => {
    expect(storyBatches([])).toEqual([])
    expect(storyBatches([story(1), story(2)])).toEqual([[story(1), story(2)]])
  })

  it('cuts at 50 stories', () => {
    const batches = storyBatches(Array.from({ length: 120 }, (_, i) => story(i)))
    expect(batches.map((b) => b.length)).toEqual([STORY_BATCH_MAX, STORY_BATCH_MAX, 20])
    expect(batches.flat().map((s) => s.id)).toEqual(Array.from({ length: 120 }, (_, i) => `s${i}`))
  })

  it('cuts under 16 KiB of JSON whatever the count', () => {
    const batches = storyBatches(Array.from({ length: 80 }, (_, i) => story(i, 200)))
    expect(batches.length).toBeGreaterThan(1)
    for (const b of batches) {
      expect(JSON.stringify(b).length).toBeLessThanOrEqual(STORY_BATCH_BYTES)
      expect(b.length).toBeLessThanOrEqual(STORY_BATCH_MAX)
    }
    expect(batches.flat()).toHaveLength(80)
  })

  it('never makes an empty batch for a story that alone is large', () => {
    const batches = storyBatches([story(1, STORY_BATCH_BYTES), story(2)])
    expect(batches.map((b) => b.length)).toEqual([1, 1])
  })

  it('keeps a batch whose JSON is exactly the limit', () => {
    const size = (pad: number) => JSON.stringify([story(1, pad), story(2)]).length
    const pad = STORY_BATCH_BYTES - size(0)
    expect(size(pad)).toBe(STORY_BATCH_BYTES)
    expect(storyBatches([story(1, pad), story(2)]).map((b) => b.length)).toEqual([2])
    expect(storyBatches([story(1, pad + 1), story(2)]).map((b) => b.length)).toEqual([1, 1])
  })
})
