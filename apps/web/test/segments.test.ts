import { expect, it } from 'vitest'
import { segOptions } from '../app/utils/segments'

it('builds the options of a segmented choice: value, label and an optional test id', () => {
  expect(
    segOptions(
      ['a', 'b'] as const,
      (v) => v.toUpperCase(),
      (v) => `t-${v}`,
    ),
  ).toEqual([
    { value: 'a', label: 'A', testid: 't-a' },
    { value: 'b', label: 'B', testid: 't-b' },
  ])
  expect(segOptions([1, 2], (n) => `${n} min`)).toEqual([
    { value: 1, label: '1 min', testid: undefined },
    { value: 2, label: '2 min', testid: undefined },
  ])
})
