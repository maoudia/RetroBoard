/** `s` without the characters of `edges` at both ends. A loop, not a regex: model answers are uncontrolled data. */
export function trimEdges(s: string, edges: string, left = edges): string {
  let a = 0
  let b = s.length
  // Stryker disable next-line ConditionalExpression,EqualityOperator: past the end s[a] is undefined, which no set of characters contains
  while (a < b && left.includes(s[a]!)) a++
  // Stryker disable next-line ConditionalExpression,EqualityOperator: before the start s[b - 1] is undefined, which no set of characters contains
  while (b > a && edges.includes(s[b - 1]!)) b--
  return s.slice(a, b)
}
