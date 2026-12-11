/** `s` without the characters of `edges` at both ends. A loop, not a regex: model answers are uncontrolled data. */
export function trimEdges(s: string, edges: string, left = edges): string {
  let a = 0
  let b = s.length
  while (a < b && left.includes(s[a]!)) a++
  while (b > a && edges.includes(s[b - 1]!)) b--
  return s.slice(a, b)
}
