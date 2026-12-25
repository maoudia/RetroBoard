/** The options of a `Segmented` choice from a list of values: the label comes from `label`, the test id from `testid`. */
export const segOptions = <T extends string | number>(
  values: readonly T[],
  label: (v: T) => string,
  testid?: (v: T) => string,
) => values.map((value) => ({ value, label: label(value), testid: testid?.(value) }))
